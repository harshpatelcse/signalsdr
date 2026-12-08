from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field

from app.core.crypto import vault
from app.core.database import get_db_connection
from app.core.redis_client import get_arq_pool
from app.core.security import AuthContext, get_current_auth
from app.services.copy_qa import grade_cold_email
from app.services.lead_discovery import discover_leads_hybrid, parse_csv_leads
from app.services.llm_router import (
    AllProvidersExhaustedError,
    detect_spam_triggers,
    generate_personalized_sequence_for_lead,
    optimize_prompt_template,
)
from app.services.verifier import verify_email_batch
from app.workers.q_mail_io import dispatch_due_emails
from app.workers.shared import compute_next_window_time, update_job_status

router = APIRouter(prefix="/campaigns", tags=["Campaigns & Sequencer"])
_ACTIVE_AUTOPILOT_TASKS: set[asyncio.Task] = set()

DEFAULT_CUSTOM_PROMPT = """Write a concise, peer-level cold email to {{first_name}} ({{job_title}}) at {{company_name}}.
Reference what {{company_name}} does based on: {{company_summary}}
Connect it cleanly to our value proposition: {{value_prop}}
Keep it under 100 words, plain-text only, zero buzzwords, and end with this low-friction CTA: {{cta}}"""

DEFAULT_SEQUENCE_STEPS = [
    {
        "step_order": 1,
        "delay_days": 0,
        "prompt_instruction": "Initial personalized cold email with specific company insight and soft CTA.",
        "reply_in_thread": False,
    },
    {
        "step_order": 2,
        "delay_days": 3,
        "prompt_instruction": "Short gentle bump (2-3 sentences) referencing the first note without being pushy.",
        "reply_in_thread": True,
    },
    {
        "step_order": 3,
        "delay_days": 4,
        "prompt_instruction": "Value-add follow-up sharing a concrete proof point / ROI outcome.",
        "reply_in_thread": True,
    },
    {
        "step_order": 4,
        "delay_days": 5,
        "prompt_instruction": "Polite breakup email closing the loop gracefully.",
        "reply_in_thread": True,
    },
]


class SequenceStepInput(BaseModel):
    step_order: int = Field(ge=1, le=10)
    delay_days: int = Field(ge=0, le=60)
    prompt_instruction: str = Field(min_length=2, max_length=2000)
    reply_in_thread: bool = True


class CreateCampaignRequest(BaseModel):
    business_profile_id: str
    name: str = Field(min_length=2, max_length=160)
    custom_prompt_template: str = Field(default=DEFAULT_CUSTOM_PROMPT)
    system_prompt_template: str = Field(default="")
    schedule_window: Dict[str, Any] = Field(
        default_factory=lambda: {"days": [1, 2, 3, 4, 5], "start_hour": 9, "end_hour": 17, "tz": "UTC"}
    )
    assigned_inbox_ids: List[str] = Field(default_factory=list)
    sequence_steps: List[SequenceStepInput] = Field(default_factory=list)
    ab_test_enabled: bool = False
    ab_variants: List[Dict[str, str]] = Field(default_factory=list)
    timezone_aware: bool = True


class UpdateCampaignRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    status: Optional[str] = Field(default=None, pattern="^(DRAFT|ACTIVE|PAUSED|COMPLETED)$")
    custom_prompt_template: Optional[str] = None
    system_prompt_template: Optional[str] = None
    schedule_window: Optional[Dict[str, Any]] = None
    assigned_inbox_ids: Optional[List[str]] = None
    sequence_steps: Optional[List[SequenceStepInput]] = None
    ab_test_enabled: Optional[bool] = None
    ab_variants: Optional[List[Dict[str, str]]] = None
    timezone_aware: Optional[bool] = None


class DiscoverLeadsRequest(BaseModel):
    seed_domains: List[str] = Field(default_factory=list)
    limit: int = Field(default=20, ge=1, le=100)
    async_mode: bool = False


class GenerateDraftsRequest(BaseModel):
    sample_only: bool = False
    sample_size: int = Field(default=5, ge=1, le=15)
    lead_ids: List[str] = Field(default_factory=list)
    async_mode: bool = False


class UpdateDraftRequest(BaseModel):
    subject: Optional[str] = Field(default=None, min_length=1, max_length=300)
    body_text: Optional[str] = Field(default=None, min_length=1, max_length=10000)


class AutopilotCampaignRequest(BaseModel):
    seed_domains: List[str] = Field(default_factory=list, max_length=25)
    lead_limit: int = Field(default=5, ge=1, le=25)
    auto_launch: bool = True
    async_mode: bool = False


class OptimizePromptRequest(BaseModel):
    prompt_template: Optional[str] = Field(default=None, max_length=6000)


def _serialize_campaign(row: Any, steps: List[Any] | None = None) -> Dict[str, Any]:
    sched = row["schedule_window"]
    raw_ab = row["ab_variants"] if "ab_variants" in row and row["ab_variants"] else []
    ab_variants = json.loads(raw_ab) if isinstance(raw_ab, str) else list(raw_ab)
    return {
        "id": str(row["id"]),
        "workspace_id": str(row["workspace_id"]),
        "business_profile_id": str(row["business_profile_id"]),
        "name": row["name"],
        "status": row["status"],
        "schedule_window": json.loads(sched) if isinstance(sched, str) else sched,
        "custom_prompt_template": row["custom_prompt_template"],
        "system_prompt_template": row["system_prompt_template"] or "",
        "assigned_inbox_ids": [str(x) for x in (row["assigned_inbox_ids"] or [])],
        "ab_test_enabled": bool(row["ab_test_enabled"]) if "ab_test_enabled" in row else False,
        "ab_variants": ab_variants,
        "timezone_aware": bool(row["timezone_aware"]) if "timezone_aware" in row else True,
        "sequence_steps": [
            {
                "id": str(s["id"]),
                "step_order": s["step_order"],
                "delay_days": s["delay_days"],
                "prompt_instruction": s["prompt_instruction"],
                "reply_in_thread": bool(s["reply_in_thread"]),
            }
            for s in (steps or [])
        ],
        "created_at": row["created_at"].isoformat(),
    }


@router.get("")
async def list_campaigns(auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            "SELECT * FROM campaigns WHERE workspace_id = $1::uuid ORDER BY created_at DESC",
            auth.workspace_id,
        )
        campaigns = []
        for r in rows:
            steps = await conn.fetch(
                "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
                str(r["id"]),
            )
            stats = await conn.fetchrow(
                """
                SELECT
                  COUNT(*) AS total_leads,
                  COUNT(*) FILTER (WHERE verification_status IN ('VALID', 'CATCH_ALL')) AS verified_leads,
                  COUNT(*) FILTER (WHERE sequence_status = 'REPLIED') AS replied_leads
                FROM leads WHERE campaign_id = $1::uuid
                """,
                str(r["id"]),
            )
            sent_count = await conn.fetchval(
                "SELECT COUNT(*) FROM outreach_emails WHERE campaign_id = $1::uuid AND status = 'SENT'",
                str(r["id"]),
            )
            item = _serialize_campaign(r, steps)
            item["summary_stats"] = {
                "total_leads": int(stats["total_leads"] or 0),
                "verified_leads": int(stats["verified_leads"] or 0),
                "replied_leads": int(stats["replied_leads"] or 0),
                "emails_sent": int(sent_count or 0),
            }
            campaigns.append(item)
    return {"campaigns": campaigns}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_campaign(payload: CreateCampaignRequest, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        bp = await conn.fetchrow(
            "SELECT id, is_icp_locked FROM business_profiles WHERE id = $1::uuid AND workspace_id = $2::uuid",
            payload.business_profile_id,
            auth.workspace_id,
        )
        if not bp:
            raise HTTPException(status_code=404, detail="Business profile not found.")

        row = await conn.fetchrow(
            """
            INSERT INTO campaigns (
                workspace_id, business_profile_id, name, status,
                schedule_window, custom_prompt_template, system_prompt_template, assigned_inbox_ids,
                ab_test_enabled, ab_variants, timezone_aware
            )
            VALUES ($1::uuid, $2::uuid, $3, 'DRAFT', $4::jsonb, $5, $6, $7::uuid[], $8, $9::jsonb, $10)
            RETURNING *
            """,
            auth.workspace_id,
            payload.business_profile_id,
            payload.name.strip(),
            json.dumps(payload.schedule_window),
            payload.custom_prompt_template,
            payload.system_prompt_template,
            payload.assigned_inbox_ids,
            payload.ab_test_enabled,
            json.dumps(payload.ab_variants),
            payload.timezone_aware,
        )
        campaign_id = str(row["id"])
        steps_to_insert = (
            [s.model_dump() for s in payload.sequence_steps] if payload.sequence_steps else DEFAULT_SEQUENCE_STEPS
        )
        for step in steps_to_insert:
            await conn.execute(
                """
                INSERT INTO sequence_steps (campaign_id, step_order, delay_days, prompt_instruction, reply_in_thread)
                VALUES ($1::uuid, $2, $3, $4, $5)
                """,
                campaign_id,
                step["step_order"],
                step["delay_days"],
                step["prompt_instruction"],
                step["reply_in_thread"],
            )
        steps = await conn.fetch(
            "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
            campaign_id,
        )
    return _serialize_campaign(row, steps)


@router.get("/{campaign_id}")
async def get_campaign(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            "SELECT * FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Campaign not found")
        steps = await conn.fetch(
            "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
            campaign_id,
        )
    return _serialize_campaign(row, steps)


@router.patch("/{campaign_id}")
async def update_campaign(
    campaign_id: str,
    payload: UpdateCampaignRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            UPDATE campaigns
            SET name = COALESCE($3, name),
                status = COALESCE($4, status),
                custom_prompt_template = COALESCE($5, custom_prompt_template),
                system_prompt_template = COALESCE($6, system_prompt_template),
                schedule_window = CASE WHEN $7::jsonb IS NOT NULL THEN $7::jsonb ELSE schedule_window END,
                assigned_inbox_ids = CASE WHEN $8::uuid[] IS NOT NULL THEN $8::uuid[] ELSE assigned_inbox_ids END,
                ab_test_enabled = COALESCE($9, ab_test_enabled),
                ab_variants = CASE WHEN $10::jsonb IS NOT NULL THEN $10::jsonb ELSE ab_variants END,
                timezone_aware = COALESCE($11, timezone_aware)
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING *
            """,
            campaign_id,
            auth.workspace_id,
            payload.name,
            payload.status,
            payload.custom_prompt_template,
            payload.system_prompt_template,
            json.dumps(payload.schedule_window) if payload.schedule_window is not None else None,
            payload.assigned_inbox_ids,
            payload.ab_test_enabled,
            json.dumps(payload.ab_variants) if payload.ab_variants is not None else None,
            payload.timezone_aware,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Campaign not found")

        if payload.sequence_steps is not None:
            await conn.execute("DELETE FROM sequence_steps WHERE campaign_id = $1::uuid", campaign_id)
            for step in payload.sequence_steps:
                await conn.execute(
                    """
                    INSERT INTO sequence_steps (campaign_id, step_order, delay_days, prompt_instruction, reply_in_thread)
                    VALUES ($1::uuid, $2, $3, $4, $5)
                    """,
                    campaign_id,
                    step.step_order,
                    step.delay_days,
                    step.prompt_instruction,
                    step.reply_in_thread,
                )

        steps = await conn.fetch(
            "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
            campaign_id,
        )
    return _serialize_campaign(row, steps)


@router.post("/{campaign_id}/leads/discover")
async def discover_campaign_leads(
    campaign_id: str,
    payload: DiscoverLeadsRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            SELECT c.id, bp.icp_blueprint, bp.is_icp_locked, bp.business_summary, bp.source_urls
            FROM campaigns c
            JOIN business_profiles bp ON bp.id = c.business_profile_id
            WHERE c.id = $1::uuid AND c.workspace_id = $2::uuid
            """,
            campaign_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Campaign not found")
        icp = json.loads(row["icp_blueprint"]) if isinstance(row["icp_blueprint"], str) else (row["icp_blueprint"] or {})
        if not icp:
            raise HTTPException(status_code=400, detail="Lock an ICP Blueprint before discovering leads.")
        business_summary = (
            json.loads(row["business_summary"])
            if isinstance(row["business_summary"], str)
            else (row["business_summary"] or {})
        )
        source_urls = (
            json.loads(row["source_urls"])
            if isinstance(row["source_urls"], str)
            else (row["source_urls"] or [])
        )

        ws = await conn.fetchrow("SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid", auth.workspace_id)
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

        if payload.async_mode:
            job = await conn.fetchrow(
                """
                INSERT INTO background_jobs (workspace_id, queue_name, job_type, entity_id, status, total_items)
                VALUES ($1::uuid, 'q_enrichment', 'discover_leads', $2::uuid, 'QUEUED', $3)
                RETURNING id
                """,
                auth.workspace_id,
                campaign_id,
                payload.limit,
            )
            try:
                arq_pool = get_arq_pool()
                await arq_pool.enqueue_job(
                    "discover_and_verify_leads_job",
                    str(job["id"]),
                    auth.workspace_id,
                    campaign_id,
                    icp,
                    payload.seed_domains,
                    payload.limit,
                    _queue_name="q_enrichment",
                )
            except Exception as exc:
                raise HTTPException(status_code=503, detail=f"Failed to enqueue enrichment job: {exc}") from exc
            return {"mode": "async", "job_id": str(job["id"])}

    # Immediate hybrid execution for snappy UX
    discovery = await discover_leads_hybrid(
        icp_blueprint=icp,
        business_summary=business_summary,
        byok_keys=byok,
        seed_domains=payload.seed_domains,
        limit=payload.limit,
        source_urls=source_urls,
    )
    raw_leads = discovery["leads"]
    emails = [l["email"] for l in raw_leads]
    ver_map = await verify_email_batch(emails, concurrency=10) if emails else {}

    inserted = 0
    suppressed_count = 0
    invalid_count = 0

    async with get_db_connection(auth.workspace_id) as conn:
        for lead in raw_leads:
            em = lead["email"].lower()
            dom = em.split("@", 1)[1] if "@" in em else ""
            is_sup = await conn.fetchval(
                """
                SELECT 1 FROM suppression_list
                WHERE workspace_id = $1::uuid
                  AND (lower(email_or_domain) = $2 OR lower(email_or_domain) = $3 OR lower(email_or_domain) = $4)
                LIMIT 1
                """,
                auth.workspace_id,
                em,
                dom,
                f"@{dom}",
            )
            if is_sup:
                suppressed_count += 1
                continue

            ver = ver_map.get(em, {"status": "PENDING", "reason": "", "confidence": 50, "signals": {}})
            if ver["status"] == "INVALID":
                invalid_count += 1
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
                auth.workspace_id,
                campaign_id,
                em,
                lead.get("first_name", ""),
                lead.get("last_name", ""),
                lead.get("job_title", ""),
                lead.get("company_name", ""),
                lead.get("company_website", ""),
                json.dumps(enrichment),
                ver["status"],
                int(ver.get("confidence") or 50),
                json.dumps(ver.get("signals") or {}),
                int(lead.get("icp_fit_score") or 50),
                json.dumps(lead.get("evidence_ledger") or []),
                str(lead.get("lead_timezone") or ""),
            )
            if res.endswith("1"):
                inserted += 1

    return {
        "mode": "sync",
        "query_spec": discovery["query_spec"],
        "sources_used": discovery["sources_used"],
        "audience_mode": discovery.get("audience_mode", "B2B"),
        "audience_notice": discovery.get("audience_notice", ""),
        "discovered": len(raw_leads),
        "inserted": inserted,
        "skipped_suppressed": suppressed_count,
        "invalid_flagged": invalid_count,
    }


@router.post("/{campaign_id}/leads/import-csv")
async def import_csv_leads(
    campaign_id: str,
    file: UploadFile = File(...),
    column_mapping: Optional[str] = Form(default=None),
    verify_now: bool = Form(default=True),
    auth: AuthContext = Depends(get_current_auth),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    mapping_dict = None
    if column_mapping:
        try:
            mapping_dict = json.loads(column_mapping)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid column_mapping JSON.")

    try:
        parsed = parse_csv_leads(raw_bytes, column_mapping=mapping_dict)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    leads = parsed["leads"]
    if not leads:
        raise HTTPException(status_code=400, detail="No valid lead rows found in CSV.")

    async with get_db_connection(auth.workspace_id) as conn:
        camp = await conn.fetchval(
            "SELECT id FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

        # Filter out workspace suppression list
        sup_rows = await conn.fetch(
            "SELECT lower(email_or_domain) AS val FROM suppression_list WHERE workspace_id = $1::uuid",
            auth.workspace_id,
        )
        sup_set = {r["val"] for r in sup_rows}

    filtered_leads: List[Dict[str, Any]] = []
    skipped_suppressed = 0
    for l in leads:
        em = l["email"].lower()
        dom = em.split("@", 1)[1] if "@" in em else ""
        if em in sup_set or dom in sup_set or f"@{dom}" in sup_set:
            skipped_suppressed += 1
            continue
        filtered_leads.append(l)

    ver_map: Dict[str, Dict[str, Any]] = {}
    if verify_now and len(filtered_leads) <= 75:
        ver_map = await verify_email_batch([l["email"] for l in filtered_leads], concurrency=12)

    inserted_ids: List[str] = []
    invalid_count = 0
    valid_count = 0
    catch_all_count = 0

    async with get_db_connection(auth.workspace_id) as conn:
        # Bulk chunked inserts (100 per chunk) using ON CONFLICT DO NOTHING
        chunk_size = 100
        for i in range(0, len(filtered_leads), chunk_size):
            chunk = filtered_leads[i : i + chunk_size]
            for l in chunk:
                em = l["email"].lower()
                ver = ver_map.get(em, {"status": "PENDING", "reason": ""})
                st = ver["status"]
                if st == "VALID":
                    valid_count += 1
                elif st == "CATCH_ALL":
                    catch_all_count += 1
                elif st == "INVALID":
                    invalid_count += 1

                enrichment = {"source": "csv_import", "verification_reason": ver.get("reason", "")}
                inserted_id = await conn.fetchval(
                    """
                    INSERT INTO leads (
                        workspace_id, campaign_id, email, first_name, last_name,
                        job_title, company_name, company_website, enrichment_data, verification_status
                    )
                    VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
                    ON CONFLICT (campaign_id, email) DO NOTHING
                    RETURNING id
                    """,
                    auth.workspace_id,
                    campaign_id,
                    em,
                    l.get("first_name", ""),
                    l.get("last_name", ""),
                    l.get("job_title", ""),
                    l.get("company_name", ""),
                    l.get("company_website", ""),
                    json.dumps(enrichment),
                    st,
                )
                if inserted_id:
                    inserted_ids.append(str(inserted_id))

        # Enqueue q_enrichment background job if large batch (>75) or requested
        job_id = None
        if verify_now and len(filtered_leads) > 75 and inserted_ids:
            job_row = await conn.fetchrow(
                """
                INSERT INTO background_jobs (workspace_id, queue_name, job_type, entity_id, status, total_items)
                VALUES ($1::uuid, 'q_enrichment', 'verify_leads', $2::uuid, 'QUEUED', $3)
                RETURNING id
                """,
                auth.workspace_id,
                campaign_id,
                len(inserted_ids),
            )
            job_id = str(job_row["id"])
            try:
                arq_pool = get_arq_pool()
                await arq_pool.enqueue_job(
                    "verify_and_enrich_campaign_leads_job",
                    job_id,
                    auth.workspace_id,
                    campaign_id,
                    inserted_ids,
                    _queue_name="q_enrichment",
                )
            except Exception:
                pass

    return {
        "headers": parsed["headers"],
        "column_mapping": parsed["column_mapping"],
        "total_in_csv": len(leads),
        "inserted": len(inserted_ids),
        "skipped_suppressed": skipped_suppressed,
        "skipped_duplicates": len(filtered_leads) - len(inserted_ids),
        "verification_summary": {
            "valid": valid_count,
            "catch_all": catch_all_count,
            "invalid": invalid_count,
            "pending": len(inserted_ids) - (valid_count + catch_all_count + invalid_count) if len(filtered_leads) > 75 else 0,
        },
        "background_job_id": job_id,
    }


@router.get("/{campaign_id}/leads")
async def get_campaign_leads(
    campaign_id: str,
    verification_status: Optional[str] = None,
    sequence_status: Optional[str] = None,
    search: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        query = """
            SELECT l.*, ea.email AS assigned_inbox_email
            FROM leads l
            LEFT JOIN email_accounts ea ON ea.id = l.assigned_inbox_id
            WHERE l.campaign_id = $1::uuid AND l.workspace_id = $2::uuid
        """
        params: List[Any] = [campaign_id, auth.workspace_id]
        idx = 3
        if verification_status:
            query += f" AND l.verification_status = ${idx}"
            params.append(verification_status)
            idx += 1
        if sequence_status:
            query += f" AND l.sequence_status = ${idx}"
            params.append(sequence_status)
            idx += 1
        if search:
            query += f" AND (l.email ILIKE ${idx} OR l.company_name ILIKE ${idx} OR l.first_name ILIKE ${idx})"
            params.append(f"%{search.strip()}%")
            idx += 1
        query += " ORDER BY l.created_at DESC LIMIT 500"
        rows = await conn.fetch(query, *params)

    leads = []
    for r in rows:
        enr = r["enrichment_data"]
        leads.append(
            {
                "id": str(r["id"]),
                "email": r["email"],
                "first_name": r["first_name"] or "",
                "last_name": r["last_name"] or "",
                "job_title": r["job_title"] or "",
                "company_name": r["company_name"] or "",
                "company_website": r["company_website"] or "",
                "enrichment_data": json.loads(enr) if isinstance(enr, str) else (enr or {}),
                "verification_status": r["verification_status"],
                "verification_confidence": int(r["verification_confidence"]) if "verification_confidence" in r and r["verification_confidence"] is not None else 50,
                "verification_signals": json.loads(r["verification_signals"]) if ("verification_signals" in r and isinstance(r["verification_signals"], str)) else (r["verification_signals"] if "verification_signals" in r and r["verification_signals"] else {}),
                "icp_fit_score": int(r["icp_fit_score"]) if "icp_fit_score" in r and r["icp_fit_score"] is not None else 0,
                "evidence_ledger": json.loads(r["evidence_ledger"]) if ("evidence_ledger" in r and isinstance(r["evidence_ledger"], str)) else (r["evidence_ledger"] if "evidence_ledger" in r and r["evidence_ledger"] else []),
                "lead_timezone": (r["lead_timezone"] if "lead_timezone" in r else "") or "",
                "sequence_status": r["sequence_status"],
                "assigned_inbox_id": str(r["assigned_inbox_id"]) if r["assigned_inbox_id"] else None,
                "assigned_inbox_email": r["assigned_inbox_email"],
                "created_at": r["created_at"].isoformat(),
            }
        )
    return {"leads": leads}


@router.post("/{campaign_id}/leads/verify")
async def verify_campaign_leads(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            """
            SELECT id, email, enrichment_data FROM leads
            WHERE campaign_id = $1::uuid AND workspace_id = $2::uuid
            LIMIT 100
            """,
            campaign_id,
            auth.workspace_id,
        )
    if not rows:
        return {"verified": 0}
    ver_map = await verify_email_batch([str(r["email"]) for r in rows], concurrency=12)
    async with get_db_connection(auth.workspace_id) as conn:
        for r in rows:
            em = str(r["email"]).lower()
            ver = ver_map.get(em, {"status": "PENDING", "reason": ""})
            enr = json.loads(r["enrichment_data"]) if isinstance(r["enrichment_data"], str) else dict(r["enrichment_data"] or {})
            enr["verification_reason"] = ver.get("reason", "")
            await conn.execute(
                "UPDATE leads SET verification_status = $2, enrichment_data = $3::jsonb WHERE id = $1::uuid",
                str(r["id"]),
                ver["status"],
                json.dumps(enr),
            )
    return {"verified": len(rows)}


@router.post("/{campaign_id}/generate-drafts")
async def generate_campaign_drafts(
    campaign_id: str,
    payload: GenerateDraftsRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        campaign = await conn.fetchrow(
            """
            SELECT c.*, bp.icp_blueprint, bp.business_summary
            FROM campaigns c
            JOIN business_profiles bp ON bp.id = c.business_profile_id
            WHERE c.id = $1::uuid AND c.workspace_id = $2::uuid
            """,
            campaign_id,
            auth.workspace_id,
        )
        if not campaign:
            raise HTTPException(status_code=404, detail="Campaign not found")

        steps = await conn.fetch(
            "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
            campaign_id,
        )
        steps_list = [dict(s) for s in steps] or DEFAULT_SEQUENCE_STEPS

        inboxes = await conn.fetch(
            "SELECT id, email FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE' ORDER BY created_at ASC",
            auth.workspace_id,
        )
        assigned_ids = [str(r["id"]) for r in inboxes]
        explicit_ids = [str(x) for x in (campaign["assigned_inbox_ids"] or [])]
        if explicit_ids:
            active_set = set(assigned_ids)
            assigned_ids = [eid for eid in explicit_ids if eid in active_set] or assigned_ids

        lead_limit = payload.sample_size if payload.sample_only else 500
        if payload.lead_ids:
            leads = await conn.fetch(
                """
                SELECT * FROM leads
                WHERE campaign_id = $1::uuid AND workspace_id = $2::uuid
                  AND id = ANY($3::uuid[])
                  AND verification_status IN ('VALID', 'CATCH_ALL', 'PENDING')
                LIMIT $4
                """,
                campaign_id,
                auth.workspace_id,
                payload.lead_ids,
                lead_limit,
            )
        else:
            leads = await conn.fetch(
                """
                SELECT * FROM leads
                WHERE campaign_id = $1::uuid AND workspace_id = $2::uuid
                  AND verification_status IN ('VALID', 'CATCH_ALL', 'PENDING')
                ORDER BY created_at ASC
                LIMIT $3
                """,
                campaign_id,
                auth.workspace_id,
                lead_limit,
            )

        if not leads:
            raise HTTPException(status_code=400, detail="No eligible leads found in this campaign.")

        if payload.async_mode and not payload.sample_only:
            job = await conn.fetchrow(
                """
                INSERT INTO background_jobs (workspace_id, queue_name, job_type, entity_id, status, total_items)
                VALUES ($1::uuid, 'q_llm_batch', 'generate_drafts', $2::uuid, 'QUEUED', $3)
                RETURNING id
                """,
                auth.workspace_id,
                campaign_id,
                len(leads),
            )
            arq_pool = get_arq_pool()
            await arq_pool.enqueue_job(
                "generate_campaign_drafts_job",
                str(job["id"]),
                auth.workspace_id,
                campaign_id,
                [str(l["id"]) for l in leads],
                _queue_name="q_llm_batch",
            )
            return {"mode": "async", "job_id": str(job["id"]), "total_leads": len(leads)}

        ws = await conn.fetchrow("SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid", auth.workspace_id)
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

    icp_blueprint = (
        json.loads(campaign["icp_blueprint"])
        if isinstance(campaign["icp_blueprint"], str)
        else (campaign["icp_blueprint"] or {})
    )
    business_summary = (
        json.loads(campaign["business_summary"])
        if isinstance(campaign["business_summary"], str)
        else (campaign["business_summary"] or {})
    )

    llm_sem = asyncio.Semaphore(2)
    ab_enabled = bool(campaign["ab_test_enabled"]) if "ab_test_enabled" in campaign else False
    raw_ab = campaign["ab_variants"] if "ab_variants" in campaign and campaign["ab_variants"] else []
    ab_variants = json.loads(raw_ab) if isinstance(raw_ab, str) else list(raw_ab)

    async def _gen_for_lead(idx: int, lead_row: Any) -> Dict[str, Any]:
        lead = dict(lead_row)
        raw_enr = lead.get("enrichment_data")
        if isinstance(raw_enr, str):
            try:
                lead["enrichment_data"] = json.loads(raw_enr)
            except Exception:
                lead["enrichment_data"] = {}
        inbox_id: Optional[str] = (
            str(lead["assigned_inbox_id"])
            if lead.get("assigned_inbox_id")
            else (assigned_ids[idx % len(assigned_ids)] if assigned_ids else None)
        )
        variant_label = "A"
        variant_instruction = ""
        if ab_enabled and ab_variants:
            chosen = ab_variants[idx % len(ab_variants)]
            if isinstance(chosen, dict):
                variant_label = str(chosen.get("label") or ("B" if idx % 2 == 1 else "A"))
                variant_instruction = str(chosen.get("instruction") or "")
        elif ab_enabled:
            variant_label = "B" if idx % 2 == 1 else "A"
            variant_instruction = "Use a concise trigger-based question angle" if variant_label == "B" else ""
        async with llm_sem:
            if idx > 0:
                await asyncio.sleep(0.35)
            res = await generate_personalized_sequence_for_lead(
                icp_blueprint=icp_blueprint,
                business_summary=business_summary,
                lead=lead,
                custom_prompt_template=campaign["custom_prompt_template"],
                system_prompt_template=campaign["system_prompt_template"] or "",
                sequence_steps=steps_list,
                byok_keys=byok,
                variant_label=variant_label,
                variant_instruction=variant_instruction,
            )
        return {"lead": lead, "inbox_id": inbox_id, "emails": res["emails"]}

    try:
        seq_results = await asyncio.gather(*[_gen_for_lead(idx, lr) for idx, lr in enumerate(leads)])
    except AllProvidersExhaustedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    generated_drafts: List[Dict[str, Any]] = []
    async with get_db_connection(auth.workspace_id) as conn:
        for item in seq_results:
            lead = item["lead"]
            inbox_id = item["inbox_id"]
            if inbox_id and not lead.get("assigned_inbox_id"):
                await conn.execute(
                    "UPDATE leads SET assigned_inbox_id = $2::uuid WHERE id = $1::uuid",
                    str(lead["id"]),
                    inbox_id,
                )
            for em in item["emails"]:
                row = await conn.fetchrow(
                    """
                    INSERT INTO outreach_emails (
                        workspace_id, campaign_id, lead_id, step_number,
                        email_account_id, subject, body_text, status,
                        variant_label, qa_score, qa_warnings
                    )
                    VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6, $7, 'DRAFT', $8, $9, $10::jsonb)
                    ON CONFLICT (campaign_id, lead_id, step_number)
                    DO UPDATE SET
                        subject = EXCLUDED.subject,
                        body_text = EXCLUDED.body_text,
                        variant_label = EXCLUDED.variant_label,
                        qa_score = EXCLUDED.qa_score,
                        qa_warnings = EXCLUDED.qa_warnings
                    WHERE outreach_emails.status = 'DRAFT'
                    RETURNING *
                    """,
                    auth.workspace_id,
                    campaign_id,
                    str(lead["id"]),
                    em["step_number"],
                    inbox_id,
                    em["subject"],
                    em["body_text"],
                    em.get("variant_label", "A"),
                    int(em.get("qa_score") or 100),
                    json.dumps(em.get("qa_warnings") or []),
                )
                if row:
                    generated_drafts.append(
                        {
                            "id": str(row["id"]),
                            "lead_id": str(lead["id"]),
                            "lead_email": lead["email"],
                            "lead_name": f"{lead.get('first_name') or ''} {lead.get('last_name') or ''}".strip(),
                            "company_name": lead.get("company_name") or "",
                            "step_number": row["step_number"],
                            "subject": row["subject"],
                            "body_text": row["body_text"],
                            "status": row["status"],
                            "variant_label": em.get("variant_label", "A"),
                            "qa_score": int(em.get("qa_score") or 100),
                            "qa_grade": em.get("qa_grade", "A"),
                            "qa_warnings": em.get("qa_warnings", []),
                            "spam_warnings": em.get("spam_warnings", []),
                        }
                    )

    return {"mode": "sync", "drafts_count": len(generated_drafts), "drafts": generated_drafts}


@router.get("/{campaign_id}/drafts")
async def list_campaign_drafts(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            """
            SELECT oe.*, l.email AS lead_email, l.first_name, l.last_name, l.company_name,
                   l.job_title, COALESCE(ea.email, 'Pending Inbox Assignment') AS from_email
            FROM outreach_emails oe
            JOIN leads l ON l.id = oe.lead_id
            LEFT JOIN email_accounts ea ON ea.id = oe.email_account_id
            WHERE oe.campaign_id = $1::uuid AND oe.workspace_id = $2::uuid
            ORDER BY l.created_at DESC, oe.step_number ASC
            LIMIT 600
            """,
            campaign_id,
            auth.workspace_id,
        )
    drafts = []
    for r in rows:
        qa = grade_cold_email(r["subject"], r["body_text"])
        raw_warn = r["qa_warnings"] if "qa_warnings" in r and r["qa_warnings"] else []
        stored_warn = json.loads(raw_warn) if isinstance(raw_warn, str) else list(raw_warn)
        drafts.append(
            {
                "id": str(r["id"]),
                "lead_id": str(r["lead_id"]),
                "lead_email": r["lead_email"],
                "lead_name": f"{r['first_name'] or ''} {r['last_name'] or ''}".strip(),
                "company_name": r["company_name"] or "",
                "job_title": r["job_title"] or "",
                "from_email": r["from_email"],
                "step_number": r["step_number"],
                "subject": r["subject"],
                "body_text": r["body_text"],
                "status": r["status"],
                "variant_label": (r["variant_label"] if "variant_label" in r else "A") or "A",
                "qa_score": int(r["qa_score"]) if "qa_score" in r and r["qa_score"] is not None else qa["qa_score"],
                "qa_grade": qa["grade"],
                "qa_warnings": stored_warn or qa["issues"],
                "scheduled_at": r["scheduled_at"].isoformat() if r["scheduled_at"] else None,
                "sent_at": r["sent_at"].isoformat() if r["sent_at"] else None,
                "spam_warnings": qa["spam_triggers"] or detect_spam_triggers(f"{r['subject']} {r['body_text']}"),
            }
        )
    return {"drafts": drafts}


@router.patch("/{campaign_id}/drafts/{draft_id}")
async def update_draft(
    campaign_id: str,
    draft_id: str,
    payload: UpdateDraftRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            UPDATE outreach_emails
            SET subject = COALESCE($4, subject),
                body_text = COALESCE($5, body_text)
            WHERE id = $1::uuid AND campaign_id = $2::uuid AND workspace_id = $3::uuid AND status = 'DRAFT'
            RETURNING *
            """,
            draft_id,
            campaign_id,
            auth.workspace_id,
            payload.subject,
            payload.body_text,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Editable draft not found.")
    return {
        "id": str(row["id"]),
        "subject": row["subject"],
        "body_text": row["body_text"],
        "status": row["status"],
        "spam_warnings": detect_spam_triggers(f"{row['subject']} {row['body_text']}"),
    }


@router.post("/{campaign_id}/drafts/regenerate-lead/{lead_id}")
async def regenerate_lead_drafts(
    campaign_id: str,
    lead_id: str,
    auth: AuthContext = Depends(get_current_auth),
):
    """Regenerates personalized sequence drafts for a single lead without affecting other leads."""
    req = GenerateDraftsRequest(sample_only=False, lead_ids=[lead_id], async_mode=False)
    return await generate_campaign_drafts(campaign_id=campaign_id, payload=req, auth=auth)


@router.post("/{campaign_id}/launch")
async def launch_campaign(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    """
    Round-robin assigns eligible leads across active subdomain inboxes, computes jittered
    scheduled_at timestamps inside the campaign's business window, and marks Step 1 QUEUED.
    """
    async with get_db_connection(auth.workspace_id) as conn:
        campaign = await conn.fetchrow(
            "SELECT * FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not campaign:
            raise HTTPException(status_code=404, detail="Campaign not found")

        assigned_ids = [str(x) for x in (campaign["assigned_inbox_ids"] or [])]
        if assigned_ids:
            inboxes = await conn.fetch(
                "SELECT * FROM email_accounts WHERE id = ANY($1::uuid[]) AND workspace_id = $2::uuid AND health_status = 'ACTIVE'",
                assigned_ids,
                auth.workspace_id,
            )
        else:
            inboxes = await conn.fetch(
                "SELECT * FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE' ORDER BY created_at ASC",
                auth.workspace_id,
            )

        if not inboxes:
            raise HTTPException(status_code=400, detail="No active subdomain inboxes available to launch.")

        inbox_list = [dict(i) for i in inboxes]
        schedule_window = (
            json.loads(campaign["schedule_window"])
            if isinstance(campaign["schedule_window"], str)
            else dict(campaign["schedule_window"] or {})
        )

        # Find all Step 1 DRAFTs whose leads are eligible and not invalid/suppressed
        draft_rows = await conn.fetch(
            """
            SELECT oe.id AS email_id, oe.lead_id, l.email AS lead_email, l.assigned_inbox_id,
                   COALESCE(l.lead_timezone, '') AS lead_timezone
            FROM outreach_emails oe
            JOIN leads l ON l.id = oe.lead_id
            WHERE oe.campaign_id = $1::uuid
              AND oe.workspace_id = $2::uuid
              AND oe.step_number = 1
              AND oe.status = 'DRAFT'
              AND l.verification_status IN ('VALID', 'CATCH_ALL', 'PENDING')
              AND l.sequence_status = 'PENDING'
            ORDER BY l.created_at ASC
            """,
            campaign_id,
            auth.workspace_id,
        )
        if not draft_rows:
            raise HTTPException(
                status_code=400,
                detail="No Step 1 drafts ready to queue. Generate drafts before launching.",
            )

        now_utc = datetime.now(timezone.utc)
        inbox_cursors: Dict[str, datetime] = {str(i["id"]): now_utc for i in inbox_list}
        inbox_daily_slots: Dict[str, int] = {str(i["id"]): 0 for i in inbox_list}
        queued_count = 0
        tz_aware = bool(campaign["timezone_aware"]) if "timezone_aware" in campaign else True

        for idx, dr in enumerate(draft_rows):
            inbox = inbox_list[idx % len(inbox_list)]
            inbox_id = str(inbox["id"])
            min_gap = int(inbox.get("min_gap_seconds") or 300)
            daily_cap = int(inbox.get("daily_limit") or 30)

            slot_idx = inbox_daily_slots[inbox_id]
            day_offset = slot_idx // max(daily_cap, 1)
            inbox_daily_slots[inbox_id] += 1

            base_t = inbox_cursors[inbox_id] + timedelta(seconds=min_gap)
            if day_offset > 0 and (slot_idx % max(daily_cap, 1)) == 0:
                base_t = now_utc + timedelta(days=day_offset)

            scheduled_at = compute_next_window_time(
                base_t,
                schedule_window,
                jitter_min_s=-90,
                jitter_max_s=120,
                lead_timezone=dr["lead_timezone"] if tz_aware else None,
            )
            inbox_cursors[inbox_id] = scheduled_at

            # Assign sticky inbox on lead and across all steps for this lead
            await conn.execute(
                "UPDATE leads SET assigned_inbox_id = $2::uuid WHERE id = $1::uuid",
                str(dr["lead_id"]),
                inbox_id,
            )
            await conn.execute(
                "UPDATE outreach_emails SET email_account_id = $2::uuid WHERE lead_id = $1::uuid AND status = 'DRAFT'",
                str(dr["lead_id"]),
                inbox_id,
            )
            await conn.execute(
                """
                UPDATE outreach_emails
                SET status = 'QUEUED',
                    scheduled_at = $2,
                    email_account_id = $3::uuid
                WHERE id = $1::uuid AND status = 'DRAFT'
                """,
                str(dr["email_id"]),
                scheduled_at,
                inbox_id,
            )
            queued_count += 1

        await conn.execute(
            """
            UPDATE campaigns
            SET status = 'ACTIVE',
                assigned_inbox_ids = $2::uuid[]
            WHERE id = $1::uuid
            """,
            campaign_id,
            [str(i["id"]) for i in inbox_list],
        )

    return {
        "campaign_id": campaign_id,
        "status": "ACTIVE",
        "queued_step1_emails": queued_count,
        "inboxes_in_rotation": [i["email"] for i in inbox_list],
    }


@router.get("/{campaign_id}/metrics")
async def get_campaign_metrics(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        camp = await conn.fetchrow(
            "SELECT id, name, status FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

        email_counts = await conn.fetchrow(
            """
            SELECT
              COUNT(*) FILTER (WHERE status = 'SENT') AS sent,
              COUNT(*) FILTER (WHERE status = 'BOUNCED') AS bounced,
              COUNT(*) FILTER (WHERE status = 'QUEUED') AS queued,
              COUNT(*) FILTER (WHERE status = 'DRAFT') AS drafts,
              COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
              COUNT(*) FILTER (WHERE status = 'FAILED') AS failed
            FROM outreach_emails
            WHERE campaign_id = $1::uuid
            """,
            campaign_id,
        )
        lead_counts = await conn.fetchrow(
            """
            SELECT
              COUNT(*) AS total,
              COUNT(*) FILTER (WHERE verification_status = 'VALID') AS valid,
              COUNT(*) FILTER (WHERE verification_status = 'CATCH_ALL') AS catch_all,
              COUNT(*) FILTER (WHERE verification_status = 'INVALID') AS invalid,
              COUNT(*) FILTER (WHERE sequence_status = 'REPLIED') AS replied,
              COUNT(*) FILTER (WHERE sequence_status = 'UNSUBSCRIBED') AS unsubscribed,
              COUNT(*) FILTER (WHERE sequence_status = 'BOUNCED') AS bounced_leads,
              COUNT(*) FILTER (WHERE sequence_status = 'COMPLETED') AS completed
            FROM leads
            WHERE campaign_id = $1::uuid
            """,
            campaign_id,
        )
        inbox_breakdown = await conn.fetch(
            """
            SELECT ea.id, ea.email, ea.health_status,
                   COUNT(oe.id) FILTER (WHERE oe.status = 'SENT') AS sent,
                   COUNT(oe.id) FILTER (WHERE oe.status = 'BOUNCED') AS bounced,
                   COUNT(oe.id) FILTER (WHERE oe.status = 'QUEUED') AS queued
            FROM email_accounts ea
            LEFT JOIN outreach_emails oe
              ON oe.email_account_id = ea.id AND oe.campaign_id = $1::uuid
            WHERE ea.workspace_id = $2::uuid
            GROUP BY ea.id, ea.email, ea.health_status
            ORDER BY sent DESC
            """,
            campaign_id,
            auth.workspace_id,
        )
        ab_rows = await conn.fetch(
            """
            SELECT COALESCE(oe.variant_label, 'A') AS variant_label,
                   COUNT(*) FILTER (WHERE oe.status = 'SENT') AS sent,
                   COUNT(DISTINCT oe.lead_id) FILTER (WHERE l.sequence_status IN ('REPLIED', 'BOOKED')) AS replied
            FROM outreach_emails oe
            JOIN leads l ON l.id = oe.lead_id
            WHERE oe.campaign_id = $1::uuid AND oe.step_number = 1
            GROUP BY COALESCE(oe.variant_label, 'A')
            ORDER BY variant_label ASC
            """,
            campaign_id,
        )

    sent = int(email_counts["sent"] or 0)
    bounced = int(email_counts["bounced"] or 0)
    replied = int(lead_counts["replied"] or 0)
    delivered = max(sent - bounced, 0)
    delivery_rate = round((delivered / sent) * 100, 1) if sent > 0 else 100.0
    reply_rate = round((replied / delivered) * 100, 1) if delivered > 0 else 0.0

    return {
        "campaign": {"id": str(camp["id"]), "name": camp["name"], "status": camp["status"]},
        "metrics": {
            "sent": sent,
            "delivered": delivered,
            "bounced": bounced,
            "queued": int(email_counts["queued"] or 0),
            "drafts": int(email_counts["drafts"] or 0),
            "cancelled": int(email_counts["cancelled"] or 0),
            "replied": replied,
            "unsubscribed": int(lead_counts["unsubscribed"] or 0),
            "delivery_rate_pct": delivery_rate,
            "reply_rate_pct": reply_rate,
            "leads_total": int(lead_counts["total"] or 0),
            "leads_valid": int(lead_counts["valid"] or 0),
            "leads_catch_all": int(lead_counts["catch_all"] or 0),
            "leads_invalid": int(lead_counts["invalid"] or 0),
        },
        "ab_variants": [
            {
                "variant": r["variant_label"],
                "sent": int(r["sent"] or 0),
                "replied": int(r["replied"] or 0),
                "reply_rate_pct": round((int(r["replied"] or 0) / int(r["sent"] or 1)) * 100, 1) if int(r["sent"] or 0) > 0 else 0.0,
            }
            for r in ab_rows
        ],
        "inboxes": [
            {
                "id": str(r["id"]),
                "email": r["email"],
                "health_status": r["health_status"],
                "sent": int(r["sent"] or 0),
                "bounced": int(r["bounced"] or 0),
                "queued": int(r["queued"] or 0),
            }
            for r in inbox_breakdown
        ],
    }


@router.get("/{campaign_id}/preflight")
async def get_campaign_preflight_audit(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    """
    Runs a pre-flight deliverability, DNS, list-hygiene, and copy-QA audit
    before launching a campaign (returns 0-100 readiness score + grade).
    """
    async with get_db_connection(auth.workspace_id) as conn:
        camp = await conn.fetchrow(
            "SELECT * FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

        inboxes = await conn.fetch(
            "SELECT email, domain, health_status, dns_status FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE'",
            auth.workspace_id,
        )
        drafts = await conn.fetch(
            "SELECT subject, body_text, qa_score FROM outreach_emails WHERE campaign_id = $1::uuid AND step_number = 1 LIMIT 100",
            campaign_id,
        )
        lead_stats = await conn.fetchrow(
            """
            SELECT COUNT(*) AS total,
                   COUNT(*) FILTER (WHERE verification_status = 'VALID') AS valid,
                   COUNT(*) FILTER (WHERE verification_status = 'INVALID') AS invalid
            FROM leads WHERE campaign_id = $1::uuid
            """,
            campaign_id,
        )

    warnings: List[str] = []
    score = 100
    if not inboxes:
        score -= 40
        warnings.append("No active sender inbox connected.")
    else:
        for ib in inboxes:
            dns = json.loads(ib["dns_status"]) if isinstance(ib["dns_status"], str) else (ib["dns_status"] or {})
            if dns.get("overall") == "FAIL":
                score -= 20
                warnings.append(f"{ib['domain']} failed SPF/DMARC checks.")

    avg_qa = 100
    if drafts:
        scores = [grade_cold_email(d["subject"], d["body_text"])["qa_score"] for d in drafts]
        avg_qa = round(sum(scores) / len(scores))
        if avg_qa < 75:
            score -= 15
            warnings.append(f"Average Step-1 Copy QA score is {avg_qa}/100 (shorten or remove AI-slop/spam triggers).")
    else:
        score -= 25
        warnings.append("No Step-1 drafts generated yet.")

    total_leads = int(lead_stats["total"] or 0)
    valid_leads = int(lead_stats["valid"] or 0)
    invalid_leads = int(lead_stats["invalid"] or 0)
    if total_leads == 0:
        score -= 25
        warnings.append("No leads in campaign.")
    elif invalid_leads > 0:
        warnings.append(f"{invalid_leads} invalid leads flagged (automatically excluded at launch).")

    score = max(0, min(100, score))
    grade = "A+" if score >= 92 else ("A" if score >= 84 else ("B" if score >= 70 else ("C" if score >= 55 else "F")))
    return {
        "campaign_id": campaign_id,
        "readiness_score": score,
        "grade": grade,
        "active_inboxes": len(inboxes),
        "avg_copy_qa_score": avg_qa,
        "leads_total": total_leads,
        "leads_valid": valid_leads,
        "leads_invalid": invalid_leads,
        "warnings": warnings,
    }


@router.post("/{campaign_id}/process-queue")
async def process_campaign_queue(campaign_id: str, auth: AuthContext = Depends(get_current_auth)):
    """Triggers immediate due-email dispatch respecting send windows, locks, and daily caps."""
    async with get_db_connection(auth.workspace_id) as conn:
        camp = await conn.fetchrow(
            "SELECT id, status FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

    result = await dispatch_due_emails({})
    return {
        "campaign_id": campaign_id,
        "status": "processed",
        **result,
    }


async def _execute_autopilot_pipeline(
    campaign_id: str,
    campaign_name: str,
    lead_count: int,
    draft_count: int,
    active_inboxes: int,
    payload: AutopilotCampaignRequest,
    auth: AuthContext,
    job_id: Optional[str] = None,
) -> Dict[str, Any]:
    discovery_result: Optional[Dict[str, Any]] = None
    if job_id:
        await update_job_status(
            job_id,
            "RUNNING",
            processed_items=0,
            total_items=3,
            result_meta={"stage": "leads", "campaign_id": campaign_id, "campaign_name": campaign_name},
        )

    if int(lead_count or 0) == 0:
        discovery_result = await discover_campaign_leads(
            campaign_id=campaign_id,
            payload=DiscoverLeadsRequest(
                seed_domains=payload.seed_domains,
                limit=payload.lead_limit,
                async_mode=False,
            ),
            auth=auth,
        )

    if job_id:
        await update_job_status(
            job_id,
            "RUNNING",
            processed_items=1,
            total_items=3,
            result_meta={
                "stage": "drafts",
                "campaign_id": campaign_id,
                "campaign_name": campaign_name,
                "discovery": discovery_result,
            },
        )

    drafts_result: Optional[Dict[str, Any]] = None
    if int(draft_count or 0) == 0:
        drafts_result = await generate_campaign_drafts(
            campaign_id=campaign_id,
            payload=GenerateDraftsRequest(
                sample_only=True,
                sample_size=payload.lead_limit,
                async_mode=False,
            ),
            auth=auth,
        )

    drafts_generated = drafts_result.get("drafts_count", 0) if drafts_result else int(draft_count or 0)
    if job_id:
        await update_job_status(
            job_id,
            "RUNNING",
            processed_items=2,
            total_items=3,
            result_meta={
                "stage": "launch",
                "campaign_id": campaign_id,
                "campaign_name": campaign_name,
                "discovery": discovery_result,
                "drafts_generated": drafts_generated,
            },
        )

    launch_result: Optional[Dict[str, Any]] = None
    queue_result: Optional[Dict[str, Any]] = None
    needs_inbox = int(active_inboxes or 0) == 0
    if payload.auto_launch and not needs_inbox:
        try:
            launch_result = await launch_campaign(campaign_id=campaign_id, auth=auth)
            queue_result = await dispatch_due_emails({})
        except HTTPException:
            pass

    final_result = {
        "campaign_id": campaign_id,
        "campaign_name": campaign_name,
        "discovery": discovery_result,
        "audience_notice": (discovery_result or {}).get("audience_notice", ""),
        "drafts_generated": drafts_generated,
        "launch": launch_result,
        "queue_dispatch": queue_result,
        "needs_inbox": needs_inbox,
    }
    if job_id:
        await update_job_status(
            job_id,
            "COMPLETED",
            processed_items=3,
            total_items=3,
            result_meta={"stage": "completed", **final_result},
        )
    return final_result


@router.post("/{campaign_id}/autopilot")
async def run_campaign_autopilot(
    campaign_id: str,
    payload: AutopilotCampaignRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    """
    One-click campaign completion:
    1) Discovers & verifies leads if none exist yet
    2) Generates personalized multi-step AI drafts if none exist yet
    3) Launches & processes due queue automatically if an active subdomain inbox is connected
    """
    async with get_db_connection(auth.workspace_id) as conn:
        camp = await conn.fetchrow(
            "SELECT id, name, status FROM campaigns WHERE id = $1::uuid AND workspace_id = $2::uuid",
            campaign_id,
            auth.workspace_id,
        )
        if not camp:
            raise HTTPException(status_code=404, detail="Campaign not found")

        lead_count = await conn.fetchval(
            "SELECT COUNT(*) FROM leads WHERE campaign_id = $1::uuid AND verification_status IN ('VALID', 'CATCH_ALL', 'PENDING')",
            campaign_id,
        )
        draft_count = await conn.fetchval(
            "SELECT COUNT(*) FROM outreach_emails WHERE campaign_id = $1::uuid",
            campaign_id,
        )
        active_inboxes = await conn.fetchval(
            "SELECT COUNT(*) FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE'",
            auth.workspace_id,
        )

        if payload.async_mode:
            job = await conn.fetchrow(
                """
                INSERT INTO background_jobs (workspace_id, queue_name, job_type, entity_id, status, total_items, result_meta)
                VALUES ($1::uuid, 'q_realtime', 'autopilot', $2::uuid, 'RUNNING', 3, $3::jsonb)
                RETURNING id
                """,
                auth.workspace_id,
                campaign_id,
                json.dumps({"stage": "leads", "campaign_id": campaign_id, "campaign_name": camp["name"]}),
            )
            job_id = str(job["id"])

    if payload.async_mode:
        async def _runner() -> None:
            try:
                await _execute_autopilot_pipeline(
                    campaign_id=campaign_id,
                    campaign_name=camp["name"],
                    lead_count=int(lead_count or 0),
                    draft_count=int(draft_count or 0),
                    active_inboxes=int(active_inboxes or 0),
                    payload=payload,
                    auth=auth,
                    job_id=job_id,
                )
            except HTTPException as exc:
                await update_job_status(job_id, "FAILED", error_message=str(exc.detail)[:500])
            except Exception as exc:
                await update_job_status(job_id, "FAILED", error_message=f"{type(exc).__name__}: {str(exc)[:460]}")

        task = asyncio.create_task(_runner(), name=f"autopilot_{campaign_id}_{job_id}")
        _ACTIVE_AUTOPILOT_TASKS.add(task)
        task.add_done_callback(_ACTIVE_AUTOPILOT_TASKS.discard)
        return {
            "mode": "async",
            "job_id": job_id,
            "campaign_id": campaign_id,
            "campaign_name": camp["name"],
        }

    return await _execute_autopilot_pipeline(
        campaign_id=campaign_id,
        campaign_name=camp["name"],
        lead_count=int(lead_count or 0),
        draft_count=int(draft_count or 0),
        active_inboxes=int(active_inboxes or 0),
        payload=payload,
        auth=auth,
    )


@router.post("/{campaign_id}/optimize-prompt")
async def ai_optimize_campaign_prompt(
    campaign_id: str,
    payload: OptimizePromptRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    """Uses OpenRouter AI + locked ICP Blueprint to sharpen the campaign's outreach prompt template."""
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            SELECT c.custom_prompt_template, bp.icp_blueprint, bp.business_summary
            FROM campaigns c
            JOIN business_profiles bp ON bp.id = c.business_profile_id
            WHERE c.id = $1::uuid AND c.workspace_id = $2::uuid
            """,
            campaign_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Campaign not found")
        ws = await conn.fetchrow("SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid", auth.workspace_id)
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

    icp = json.loads(row["icp_blueprint"]) if isinstance(row["icp_blueprint"], str) else (row["icp_blueprint"] or {})
    bs = json.loads(row["business_summary"]) if isinstance(row["business_summary"], str) else (row["business_summary"] or {})
    src_prompt = (payload.prompt_template or row["custom_prompt_template"] or DEFAULT_CUSTOM_PROMPT).strip()
    try:
        return await optimize_prompt_template(
            prompt_template=src_prompt,
            icp_blueprint=icp,
            business_summary=bs,
            byok_keys=byok,
        )
    except AllProvidersExhaustedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
