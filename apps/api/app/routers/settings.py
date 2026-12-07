from __future__ import annotations

import json
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.crypto import mask_secret, vault
from app.core.database import get_db_connection
from app.core.redis_client import close_circuit
from app.core.security import AuthContext, create_webhook_token, get_current_auth
from app.services.llm_router import DEFAULT_PROVIDER_ORDER, get_llm_health_snapshot

router = APIRouter(prefix="/settings", tags=["Settings, BYOK & Suppression"])


class UpdateByokRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None
    openrouter_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    apollo_api_key: Optional[str] = None
    hunter_api_key: Optional[str] = None
    datagma_api_key: Optional[str] = None
    cufinder_api_key: Optional[str] = None


class AddSuppressionRequest(BaseModel):
    entries: List[str] = Field(min_length=1, max_length=500)
    reason: str = Field(default="MANUAL", pattern="^(MANUAL|UNSUBSCRIBED|BOUNCED)$")


@router.get("/overview")
async def get_settings_overview(auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        ws = await conn.fetchrow(
            "SELECT id, name, plan_tier, byok_keys_encrypted FROM workspaces WHERE id = $1::uuid",
            auth.workspace_id,
        )
        sup = await conn.fetch(
            "SELECT id, email_or_domain, reason, created_at FROM suppression_list WHERE workspace_id = $1::uuid ORDER BY created_at DESC LIMIT 500",
            auth.workspace_id,
        )
        jobs = await conn.fetch(
            "SELECT * FROM background_jobs WHERE workspace_id = $1::uuid ORDER BY created_at DESC LIMIT 20",
            auth.workspace_id,
        )
        usage = await conn.fetchrow(
            """
            SELECT
                (SELECT COUNT(*) FROM leads WHERE workspace_id = $1::uuid) AS total_leads,
                (SELECT COUNT(*) FROM campaigns WHERE workspace_id = $1::uuid) AS total_campaigns,
                (SELECT COUNT(*) FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE') AS active_inboxes,
                (SELECT COALESCE(SUM(daily_limit), 0) FROM email_accounts WHERE workspace_id = $1::uuid AND health_status = 'ACTIVE') AS inbox_daily_cap,
                (SELECT COUNT(*) FROM outreach_emails WHERE workspace_id = $1::uuid AND status = 'SENT' AND sent_at >= date_trunc('day', now())) AS sent_today
            """,
            auth.workspace_id,
        )

    cfg = get_settings()
    webhook_token = create_webhook_token(auth.workspace_id)
    webhook_path = f"{cfg.API_V1_PREFIX}/webhooks/email-events?token={webhook_token}"
    decrypted = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}
    masked = {k: mask_secret(v) for k, v in decrypted.items() if v}
    llm_health = await get_llm_health_snapshot(decrypted)

    return {
        "workspace": {"id": str(ws["id"]), "name": ws["name"], "plan_tier": ws["plan_tier"]},
        "usage": {
            "total_leads": int(usage["total_leads"] or 0),
            "total_campaigns": int(usage["total_campaigns"] or 0),
            "active_inboxes": int(usage["active_inboxes"] or 0),
            "sent_today": int(usage["sent_today"] or 0),
            "daily_send_cap": max(int(usage["inbox_daily_cap"] or 0), 30),
        },
        "webhook_path": webhook_path,
        "byok_masked": masked,
        "llm_health": llm_health,
        "suppression_list": [
            {
                "id": str(r["id"]),
                "email_or_domain": r["email_or_domain"],
                "reason": r["reason"],
                "created_at": r["created_at"].isoformat(),
            }
            for r in sup
        ],
        "recent_jobs": [
            {
                "id": str(j["id"]),
                "queue_name": j["queue_name"],
                "job_type": j["job_type"],
                "status": j["status"],
                "processed_items": j["processed_items"],
                "total_items": j["total_items"],
                "error_message": j["error_message"],
                "created_at": j["created_at"].isoformat(),
            }
            for j in jobs
        ],
    }


@router.put("/byok")
async def update_byok_keys(payload: UpdateByokRequest, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        ws = await conn.fetchrow(
            "SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid",
            auth.workspace_id,
        )
        current: Dict[str, str] = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}

        incoming = payload.model_dump(exclude_unset=True)
        for k, v in incoming.items():
            if v is None:
                continue
            cleaned = v.strip()
            if cleaned == "":
                current.pop(k, None)
            else:
                current[k] = cleaned

        encrypted = vault.encrypt_dict(current)
        await conn.execute(
            "UPDATE workspaces SET byok_keys_encrypted = $2 WHERE id = $1::uuid",
            auth.workspace_id,
            encrypted,
        )

    masked = {k: mask_secret(v) for k, v in current.items() if v}
    return {"byok_masked": masked, "llm_health": await get_llm_health_snapshot(current)}


@router.post("/llm-circuits/reset")
async def reset_llm_circuits(auth: AuthContext = Depends(get_current_auth)):
    for p in DEFAULT_PROVIDER_ORDER:
        try:
            await close_circuit(p)
        except RuntimeError:
            pass
    return {"status": "reset"}


@router.post("/suppression", status_code=status.HTTP_201_CREATED)
async def add_suppression_entries(
    payload: AddSuppressionRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    added = 0
    async with get_db_connection(auth.workspace_id) as conn:
        for raw in payload.entries:
            val = raw.strip().lower()
            if not val:
                continue
            res = await conn.execute(
                """
                INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
                VALUES ($1::uuid, $2, $3)
                ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
                """,
                auth.workspace_id,
                val,
                payload.reason,
            )
            if res.endswith("1"):
                added += 1
            # Cancel any pending follow-ups matching this email or domain
            await conn.execute(
                """
                UPDATE outreach_emails oe
                SET status = 'CANCELLED'
                FROM leads l
                WHERE oe.lead_id = l.id
                  AND oe.workspace_id = $1::uuid
                  AND oe.status IN ('QUEUED', 'DRAFT')
                  AND (lower(l.email) = $2 OR lower(l.email) LIKE $3)
                """,
                auth.workspace_id,
                val,
                f"%@{val.lstrip('@')}",
            )
    return {"added": added}


@router.delete("/suppression/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_suppression_entry(entry_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        res = await conn.execute(
            "DELETE FROM suppression_list WHERE id = $1::uuid AND workspace_id = $2::uuid",
            entry_id,
            auth.workspace_id,
        )
        if res == "DELETE 0":
            raise HTTPException(status_code=404, detail="Suppression entry not found")
    return None


@router.get("/jobs/{job_id}")
async def get_job_status(job_id: str, auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        job = await conn.fetchrow(
            "SELECT * FROM background_jobs WHERE id = $1::uuid AND workspace_id = $2::uuid",
            job_id,
            auth.workspace_id,
        )
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
    return {
        "id": str(job["id"]),
        "queue_name": job["queue_name"],
        "job_type": job["job_type"],
        "status": job["status"],
        "processed_items": job["processed_items"],
        "total_items": job["total_items"],
        "result_meta": json.loads(job["result_meta"]) if isinstance(job["result_meta"], str) else (job["result_meta"] or {}),
        "error_message": job["error_message"],
    }
