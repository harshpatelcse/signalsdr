from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.database import get_db_connection
from app.core.security import AuthContext, get_current_auth

router = APIRouter(prefix="/replies", tags=["Unified Replies"])


class UpdateReplyRequest(BaseModel):
    is_read: Optional[bool] = None
    sentiment: Optional[str] = None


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
