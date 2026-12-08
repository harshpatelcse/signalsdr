from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List

from arq import Retry
from arq.connections import RedisSettings

from app.core.config import get_settings
from app.core.database import get_pool
from app.services.llm_router import AllProvidersExhaustedError, generate_personalized_sequence_for_lead
from app.workers.shared import get_workspace_byok, update_job_status, worker_shutdown, worker_startup


async def generate_campaign_drafts_job(
    ctx: Dict[str, Any],
    job_id: str,
    workspace_id: str,
    campaign_id: str,
    lead_ids: List[str],
) -> Dict[str, Any]:
    """
    Batch-generates personalized Step 1 + follow-up drafts for eligible leads.
    Implements exponential backoff (2m -> 5m -> 15m) and Dead-Letter Queue (DLQ) fallback
    if all LLM waterfall providers are temporarily exhausted.
    """
    job_try = int(ctx.get("job_try", 1))
    pool = get_pool()

    await update_job_status(job_id, "RUNNING", processed_items=0, total_items=len(lead_ids))

    try:
        async with pool.acquire() as conn:
            campaign = await conn.fetchrow(
                """
                SELECT c.*, bp.icp_blueprint, bp.business_summary
                FROM campaigns c
                JOIN business_profiles bp ON bp.id = c.business_profile_id
                WHERE c.id = $1::uuid AND c.workspace_id = $2::uuid
                """,
                campaign_id,
                workspace_id,
            )
            if not campaign:
                raise RuntimeError("Campaign not found")

            steps = await conn.fetch(
                "SELECT * FROM sequence_steps WHERE campaign_id = $1::uuid ORDER BY step_order ASC",
                campaign_id,
            )
            steps_list = [dict(s) for s in steps] or [
                {
                    "step_order": 1,
                    "delay_days": 0,
                    "prompt_instruction": "Write an initial cold outreach email tailored to their role.",
                    "reply_in_thread": False,
                }
            ]

            inboxes = await conn.fetch(
                """
                SELECT id FROM email_accounts
                WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE'
                ORDER BY created_at ASC
                """,
                workspace_id,
            )
            assigned_ids = list(campaign["assigned_inbox_ids"] or []) or [r["id"] for r in inboxes]

            leads = await conn.fetch(
                """
                SELECT * FROM leads
                WHERE campaign_id = $1::uuid AND id = ANY($2::uuid[])
                """,
                campaign_id,
                lead_ids,
            )

        byok = await get_workspace_byok(workspace_id)
        icp_blueprint = dict(campaign["icp_blueprint"] or {})
        business_summary = dict(campaign["business_summary"] or {})
        ab_enabled = bool(campaign["ab_test_enabled"]) if "ab_test_enabled" in campaign else False
        raw_ab = campaign["ab_variants"] if "ab_variants" in campaign and campaign["ab_variants"] else []
        ab_variants = json.loads(raw_ab) if isinstance(raw_ab, str) else list(raw_ab)

        generated_total = 0
        for idx, lead_row in enumerate(leads):
            lead = dict(lead_row)
            inbox_id = (
                str(lead["assigned_inbox_id"])
                if lead.get("assigned_inbox_id")
                else (str(assigned_ids[idx % len(assigned_ids)]) if assigned_ids else None)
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
                variant_instruction = "Use a direct peer-to-peer problem question" if variant_label == "B" else ""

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

            async with pool.acquire() as conn:
                async with conn.transaction():
                    if inbox_id and not lead.get("assigned_inbox_id"):
                        await conn.execute(
                            "UPDATE leads SET assigned_inbox_id = $2::uuid WHERE id = $1::uuid",
                            str(lead["id"]),
                            inbox_id,
                        )
                    for em in res["emails"]:
                        await conn.execute(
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
                            """,
                            workspace_id,
                            campaign_id,
                            str(lead["id"]),
                            em["step_number"],
                            inbox_id,
                            em["subject"],
                            em["body_text"],
                            em.get("variant_label", variant_label),
                            int(em.get("qa_score") or 100),
                            json.dumps(em.get("qa_warnings") or []),
                        )
                        generated_total += 1

            await update_job_status(job_id, "RUNNING", processed_items=idx + 1, total_items=len(leads))
            await asyncio.sleep(0.05)

        meta = {"leads_processed": len(leads), "drafts_written": generated_total}
        await update_job_status(job_id, "COMPLETED", processed_items=len(leads), total_items=len(leads), result_meta=meta)
        return meta

    except AllProvidersExhaustedError as exc:
        backoff_map = {1: 120, 2: 300, 3: 900}
        if job_try <= 3:
            defer_s = backoff_map.get(job_try, 900)
            await update_job_status(
                job_id,
                "QUEUED",
                error_message=f"All LLM providers busy (attempt {job_try}). Retrying in {defer_s}s: {exc}",
            )
            raise Retry(defer=defer_s) from exc

        await update_job_status(job_id, "DLQ", error_message=f"Moved to DLQ after retries: {exc}")
        return {"status": "DLQ", "error": str(exc)}
    except Exception as exc:
        await update_job_status(job_id, "FAILED", error_message=str(exc)[:500])
        raise


class WorkerSettings:
    queue_name = "q_llm_batch"
    functions = [generate_campaign_drafts_job]
    on_startup = worker_startup
    on_shutdown = worker_shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().REDIS_URL)
    max_jobs = 5
    max_tries = 4
    job_timeout = 600
