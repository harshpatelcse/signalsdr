from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List

from arq.connections import RedisSettings

from app.core.config import get_settings
from app.core.database import get_pool
from app.services.lead_discovery import discover_leads_hybrid
from app.services.scraper import micro_enrich_company_website
from app.services.verifier import verify_email_batch
from app.workers.shared import get_workspace_byok, update_job_status, worker_shutdown, worker_startup


async def _is_suppressed(conn: Any, workspace_id: str, email: str) -> bool:
    em = email.lower()
    dom = em.split("@", 1)[1] if "@" in em else ""
    row = await conn.fetchval(
        """
        SELECT 1 FROM suppression_list
        WHERE workspace_id = $1::uuid
          AND (lower(email_or_domain) = $2 OR lower(email_or_domain) = $3 OR lower(email_or_domain) = $4)
        LIMIT 1
        """,
        workspace_id,
        em,
        dom,
        f"@{dom}",
    )
    return bool(row)


async def discover_and_verify_leads_job(
    ctx: Dict[str, Any],
    job_id: str,
    workspace_id: str,
    campaign_id: str,
    icp_blueprint: Dict[str, Any],
    seed_domains: List[str],
    limit: int = 25,
) -> Dict[str, Any]:
    await update_job_status(job_id, "RUNNING", processed_items=0, total_items=limit)
    try:
        byok = await get_workspace_byok(workspace_id)
        pool = get_pool()
        business_summary: Dict[str, Any] = {}
        source_urls: List[str] = []
        async with pool.acquire() as conn:
            bp_row = await conn.fetchrow(
                """
                SELECT bp.business_summary, bp.source_urls
                FROM campaigns c
                JOIN business_profiles bp ON bp.id = c.business_profile_id
                WHERE c.id = $1::uuid AND c.workspace_id = $2::uuid
                """,
                campaign_id,
                workspace_id,
            )
            if bp_row and bp_row["business_summary"]:
                raw_bs = bp_row["business_summary"]
                business_summary = json.loads(raw_bs) if isinstance(raw_bs, str) else dict(raw_bs)
            if bp_row and bp_row["source_urls"]:
                raw_su = bp_row["source_urls"]
                source_urls = json.loads(raw_su) if isinstance(raw_su, str) else list(raw_su)

        discovery = await discover_leads_hybrid(
            icp_blueprint=icp_blueprint,
            business_summary=business_summary,
            byok_keys=byok,
            seed_domains=seed_domains,
            limit=limit,
            source_urls=source_urls,
        )
        raw_leads = discovery["leads"]
        emails = [l["email"] for l in raw_leads]
        verification_map = await verify_email_batch(emails, concurrency=10) if emails else {}

        inserted = 0
        skipped_suppressed = 0
        skipped_invalid = 0

        async with pool.acquire() as conn:
            for lead in raw_leads:
                em = lead["email"].lower()
                if await _is_suppressed(conn, workspace_id, em):
                    skipped_suppressed += 1
                    continue

                ver = verification_map.get(em, {"status": "PENDING", "reason": "", "confidence": 50, "signals": {}})
                ver_status = ver["status"]
                if ver_status == "INVALID":
                    skipped_invalid += 1

                enrichment = lead.get("enrichment_data") or {}
                enrichment["verification_reason"] = ver.get("reason", "")
                enrichment["source"] = lead.get("source", "discovery")

                res = await conn.execute(
                    """
                    INSERT INTO leads (
                        workspace_id, campaign_id, email, first_name, last_name,
                        job_title, company_name, company_website, enrichment_data, verification_status,
                        verification_confidence, verification_signals, icp_fit_score, evidence_ledger, lead_timezone
                    )
                    VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::jsonb, $13, $14::jsonb, $15)
                    ON CONFLICT (campaign_id, email) DO NOTHING
                    """,
                    workspace_id,
                    campaign_id,
                    em,
                    lead.get("first_name", ""),
                    lead.get("last_name", ""),
                    lead.get("job_title", ""),
                    lead.get("company_name", ""),
                    lead.get("company_website", ""),
                    json.dumps(enrichment),
                    ver_status,
                    int(ver.get("confidence") or 50),
                    json.dumps(ver.get("signals") or {}),
                    int(lead.get("icp_fit_score") or 50),
                    json.dumps(lead.get("evidence_ledger") or []),
                    str(lead.get("lead_timezone") or ""),
                )
                if res.endswith("1"):
                    inserted += 1

        meta = {
            "sources_used": discovery["sources_used"],
            "discovered": len(raw_leads),
            "inserted": inserted,
            "skipped_suppressed": skipped_suppressed,
            "invalid_flagged": skipped_invalid,
        }
        await update_job_status(job_id, "COMPLETED", processed_items=len(raw_leads), total_items=len(raw_leads), result_meta=meta)
        return meta
    except Exception as exc:
        await update_job_status(job_id, "FAILED", error_message=str(exc)[:500])
        raise


async def verify_and_enrich_campaign_leads_job(
    ctx: Dict[str, Any],
    job_id: str,
    workspace_id: str,
    campaign_id: str,
    lead_ids: List[str],
) -> Dict[str, Any]:
    await update_job_status(job_id, "RUNNING", processed_items=0, total_items=len(lead_ids))
    pool = get_pool()
    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT id, email, company_website, enrichment_data
                FROM leads
                WHERE campaign_id = $1::uuid AND id = ANY($2::uuid[])
                """,
                campaign_id,
                lead_ids,
            )

        emails = [str(r["email"]) for r in rows]
        ver_map = await verify_email_batch(emails, concurrency=10)

        async def _enrich_row(row: Any) -> Dict[str, Any]:
            existing = row["enrichment_data"] if isinstance(row["enrichment_data"], dict) else {}
            if row["company_website"] and not existing.get("company_summary"):
                site_data = await micro_enrich_company_website(row["company_website"])
                existing = {**existing, **site_data}
            em = str(row["email"]).lower()
            ver = ver_map.get(em, {"status": "PENDING", "reason": ""})
            existing["verification_reason"] = ver.get("reason", "")
            return {
                "id": str(row["id"]),
                "status": ver["status"],
                "enrichment_data": existing,
            }

        enriched_updates = await asyncio.gather(*[_enrich_row(r) for r in rows])

        async with pool.acquire() as conn:
            for item in enriched_updates:
                await conn.execute(
                    """
                    UPDATE leads
                    SET verification_status = $2,
                        enrichment_data = $3::jsonb
                    WHERE id = $1::uuid
                    """,
                    item["id"],
                    item["status"],
                    json.dumps(item["enrichment_data"]),
                )

        meta = {"verified_count": len(enriched_updates)}
        await update_job_status(
            job_id,
            "COMPLETED",
            processed_items=len(enriched_updates),
            total_items=len(rows),
            result_meta=meta,
        )
        return meta
    except Exception as exc:
        await update_job_status(job_id, "FAILED", error_message=str(exc)[:500])
        raise


class WorkerSettings:
    queue_name = "q_enrichment"
    functions = [discover_and_verify_leads_job, verify_and_enrich_campaign_leads_job]
    on_startup = worker_startup
    on_shutdown = worker_shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().REDIS_URL)
    max_jobs = 8
    job_timeout = 300
