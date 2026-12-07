from __future__ import annotations

from fastapi import APIRouter

from app.core.database import get_pool
from app.core.security import decode_unsubscribe_token

router = APIRouter(tags=["Compliance & Webhooks"])


async def _process_unsubscribe(token: str):
    claims = decode_unsubscribe_token(token)
    workspace_id = claims["workspace_id"]
    lead_id = claims["lead_id"]
    email_l = claims["email"].lower()

    pool = get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute(
                """
                INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
                VALUES ($1::uuid, $2, 'UNSUBSCRIBED')
                ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
                """,
                workspace_id,
                email_l,
            )
            await conn.execute(
                "UPDATE leads SET sequence_status = 'UNSUBSCRIBED' WHERE id = $1::uuid AND workspace_id = $2::uuid",
                lead_id,
                workspace_id,
            )
            await conn.execute(
                """
                UPDATE outreach_emails
                SET status = 'CANCELLED'
                WHERE lead_id = $1::uuid
                  AND workspace_id = $2::uuid
                  AND status IN ('QUEUED', 'DRAFT')
                """,
                lead_id,
                workspace_id,
            )

    return {
        "status": "unsubscribed",
        "email": email_l,
        "message": "You have been unsubscribed and all pending follow-ups have been cancelled.",
    }


@router.get("/unsubscribe/{token}")
async def one_click_unsubscribe_get(token: str):
    return await _process_unsubscribe(token)


@router.post("/unsubscribe/{token}")
async def one_click_unsubscribe_post(token: str):
    return await _process_unsubscribe(token)
