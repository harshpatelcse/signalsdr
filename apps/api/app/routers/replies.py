from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.crypto import vault
from app.core.database import get_db_connection
from app.core.security import AuthContext, get_current_auth
from app.services.llm_router import AllProvidersExhaustedError, draft_reply_to_prospect
from app.services.mailer import send_gmail_api_email, send_smtp_email

router = APIRouter(prefix="/replies", tags=["Unified Replies"])


class UpdateReplyRequest(BaseModel):
    is_read: Optional[bool] = None
    sentiment: Optional[str] = None


class SendReplyRequest(BaseModel):
    subject: str
    body_text: str


@router.get("")
async def list_replies(
    campaign_id: Optional[str] = None,
    classification: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        query = """
            SELECT r.*,
                   c.name AS campaign_name,
                   l.first_name, l.last_name, l.job_title, l.company_name,
                   l.enrichment_data, l.sequence_status,
                   ea.email AS inbox_email
            FROM replies r
            JOIN campaigns c ON c.id = r.campaign_id
            JOIN leads l ON l.id = r.lead_id
            JOIN email_accounts ea ON ea.id = r.email_account_id
            WHERE r.workspace_id = $1::uuid
        """
        params = [auth.workspace_id]
        idx = 2
        if campaign_id:
            query += f" AND r.campaign_id = ${idx}::uuid"
            params.append(campaign_id)
            idx += 1
        if classification:
            query += f" AND r.classification = ${idx}"
            params.append(classification)
            idx += 1
        query += " ORDER BY r.received_at DESC LIMIT 250"
        rows = await conn.fetch(query, *params)

        replies = []
        for r in rows:
            thread = await conn.fetch(
                """
                SELECT step_number, subject, body_text, status, sent_at
                FROM outreach_emails
                WHERE lead_id = $1::uuid AND status IN ('SENT', 'BOUNCED', 'CANCELLED')
                ORDER BY step_number ASC
                """,
                str(r["lead_id"]),
            )
            replies.append(
                {
                    "id": str(r["id"]),
                    "campaign_id": str(r["campaign_id"]),
                    "campaign_name": r["campaign_name"],
                    "lead_id": str(r["lead_id"]),
                    "lead_name": f"{r['first_name'] or ''} {r['last_name'] or ''}".strip() or r["from_email"],
                    "job_title": r["job_title"] or "",
                    "company_name": r["company_name"] or "",
                    "enrichment_data": json.loads(r["enrichment_data"])
                    if isinstance(r["enrichment_data"], str)
                    else (r["enrichment_data"] or {}),
                    "sequence_status": r["sequence_status"],
                    "inbox_email": r["inbox_email"],
                    "from_email": r["from_email"],
                    "subject": r["subject"] or "",
                    "body_snippet": r["body_snippet"] or "",
                    "classification": r["classification"],
                    "intent_label": (r["intent_label"] if "intent_label" in r else None) or r["classification"],
                    "ooo_return_at": r["ooo_return_at"].isoformat() if ("ooo_return_at" in r and r["ooo_return_at"]) else None,
                    "referral_email": (r["referral_email"] if "referral_email" in r else "") or "",
                    "sentiment": r["sentiment"],
                    "is_read": bool(r["is_read"]),
                    "received_at": r["received_at"].isoformat(),
                    "thread": [
                        {
                            "step_number": t["step_number"],
                            "subject": t["subject"],
                            "body_text": t["body_text"],
                            "status": t["status"],
                            "sent_at": t["sent_at"].isoformat() if t["sent_at"] else None,
                        }
                        for t in thread
                    ],
                }
            )
    return {"replies": replies}


@router.patch("/{reply_id}")
async def update_reply(
    reply_id: str,
    payload: UpdateReplyRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            UPDATE replies
            SET is_read = COALESCE($3, is_read),
                sentiment = COALESCE($4, sentiment)
            WHERE id = $1::uuid AND workspace_id = $2::uuid
            RETURNING id, is_read, sentiment
            """,
            reply_id,
            auth.workspace_id,
            payload.is_read,
            payload.sentiment,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Reply not found")
    return {"id": str(row["id"]), "is_read": bool(row["is_read"]), "sentiment": row["sentiment"]}


@router.post("/{reply_id}/ai-draft")
async def ai_draft_reply_response(reply_id: str, auth: AuthContext = Depends(get_current_auth)):
    """Generates a ready-to-send AI response tailored to the prospect's reply and locked ICP."""
    async with get_db_connection(auth.workspace_id) as conn:
        r = await conn.fetchrow(
            """
            SELECT r.*, l.first_name, l.last_name, l.company_name,
                   bp.icp_blueprint, bp.business_summary
            FROM replies r
            JOIN leads l ON l.id = r.lead_id
            JOIN campaigns c ON c.id = r.campaign_id
            JOIN business_profiles bp ON bp.id = c.business_profile_id
            WHERE r.id = $1::uuid AND r.workspace_id = $2::uuid
            """,
            reply_id,
            auth.workspace_id,
        )
        if not r:
            raise HTTPException(status_code=404, detail="Reply not found")
        ws = await conn.fetchrow("SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid", auth.workspace_id)
        byok = vault.decrypt_dict(ws["byok_keys_encrypted"]) if ws and ws["byok_keys_encrypted"] else {}
        thread = await conn.fetch(
            """
            SELECT step_number, subject, body_text
            FROM outreach_emails
            WHERE lead_id = $1::uuid AND status = 'SENT'
            ORDER BY step_number ASC
            """,
            str(r["lead_id"]),
        )

    icp = json.loads(r["icp_blueprint"]) if isinstance(r["icp_blueprint"], str) else (r["icp_blueprint"] or {})
    bs = json.loads(r["business_summary"]) if isinstance(r["business_summary"], str) else (r["business_summary"] or {})
    prospect_name = f"{r['first_name'] or ''} {r['last_name'] or ''}".strip() or r["from_email"]
    try:
        res = await draft_reply_to_prospect(
            prospect_name=prospect_name,
            company_name=r["company_name"] or "",
            inbound_subject=r["subject"] or "",
            inbound_body=r["body_snippet"] or "",
            outbound_thread=[dict(t) for t in thread],
            icp_blueprint=icp,
            business_summary=bs,
            byok_keys=byok,
        )
        return res
    except AllProvidersExhaustedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/{reply_id}/send")
async def send_reply_in_thread(
    reply_id: str,
    payload: SendReplyRequest,
    auth: AuthContext = Depends(get_current_auth),
):
    """Sends a manual or AI-assisted reply back to the prospect inside the same email thread."""
    async with get_db_connection(auth.workspace_id) as conn:
        row = await conn.fetchrow(
            """
            SELECT r.from_email AS to_email, r.imap_message_id, r.campaign_id, r.lead_id,
                   ea.id AS inbox_id, ea.email AS from_email, ea.sender_name,
                   ea.smtp_host, ea.smtp_port, ea.credentials_encrypted
            FROM replies r
            JOIN email_accounts ea ON ea.id = r.email_account_id
            WHERE r.id = $1::uuid AND r.workspace_id = $2::uuid
            """,
            reply_id,
            auth.workspace_id,
        )
        if not row:
            raise HTTPException(status_code=404, detail="Reply or connected inbox not found")

    creds = vault.decrypt_dict(row["credentials_encrypted"])
    settings = get_settings()
    unsub_url = f"{settings.FRONTEND_URL.rstrip('/')}/unsubscribe/reply"
    try:
        if creds.get("auth_type") == "oauth2_google":
            msg_id, updated_creds = await send_gmail_api_email(
                creds=creds,
                client_id=settings.GOOGLE_CLIENT_ID,
                client_secret=settings.GOOGLE_CLIENT_SECRET,
                from_email=row["from_email"],
                sender_name=row["sender_name"],
                to_email=row["to_email"],
                subject=payload.subject,
                body_text=payload.body_text,
                unsubscribe_url=unsub_url,
                in_reply_to=row["imap_message_id"] or None,
                references=row["imap_message_id"] or None,
            )
            if updated_creds != creds:
                async with get_db_connection(auth.workspace_id) as conn:
                    await conn.execute(
                        "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                        str(row["inbox_id"]),
                        vault.encrypt_dict(updated_creds),
                    )
        else:
            msg_id = await send_smtp_email(
                smtp_host=row["smtp_host"],
                smtp_port=int(row["smtp_port"]),
                username=creds.get("username") or row["from_email"],
                password=creds.get("password") or "",
                from_email=row["from_email"],
                sender_name=row["sender_name"],
                to_email=row["to_email"],
                subject=payload.subject,
                body_text=payload.body_text,
                unsubscribe_url=unsub_url,
                in_reply_to=row["imap_message_id"] or None,
                references=row["imap_message_id"] or None,
            )
        async with get_db_connection(auth.workspace_id) as conn:
            await conn.execute("UPDATE replies SET is_read = TRUE WHERE id = $1::uuid", reply_id)
        return {"status": "sent", "to_email": row["to_email"], "message_id": msg_id}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to send reply: {exc}") from exc
