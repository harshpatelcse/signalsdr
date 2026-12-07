from __future__ import annotations

import json
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Header, HTTPException, Query, Request

from app.core.database import get_db_connection, get_pool
from app.core.security import decode_unsubscribe_token, decode_webhook_token
from app.services.outbound_webhooks import dispatch_workspace_webhooks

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


BOUNCE_EVENT_NAMES = {
    "bounce",
    "bounced",
    "hard_bounce",
    "soft_bounce",
    "blocked",
    "invalid_email",
    "email.bounced",
    "email.delivery_delayed",
}
OPT_OUT_EVENT_NAMES = {
    "spam",
    "complaint",
    "unsubscribe",
    "unsubscribed",
    "email.complained",
    "group_unsubscribe",
}


def parse_email_event_payload(payload: Any) -> List[Tuple[str, str, str]]:
    """
    Normalizes Brevo, Resend, or generic webhook payloads into
    [(email, classification, detail_note)] tuples.
    """
    items = payload if isinstance(payload, list) else [payload]
    normalized: List[Tuple[str, str, str]] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        data = raw.get("data") if isinstance(raw.get("data"), dict) else raw
        ev = str(raw.get("event") or raw.get("type") or data.get("event") or "").strip().lower()
        target = data.get("email") or raw.get("email")
        if not target and isinstance(data.get("to"), list) and data["to"]:
            target = data["to"][0]
        email_l = str(target or "").strip().lower()
        if not email_l or "@" not in email_l:
            continue

        if ev in BOUNCE_EVENT_NAMES:
            reason = str(data.get("reason") or raw.get("reason") or f"Provider bounce webhook ({ev})")
            normalized.append((email_l, "BOUNCE", reason[:300]))
        elif ev in OPT_OUT_EVENT_NAMES:
            normalized.append((email_l, "UNSUBSCRIBE", f"Provider suppression webhook ({ev})"))
    return normalized


@router.post("/webhooks/email-events")
async def ingest_provider_email_events(
    request: Request,
    token: Optional[str] = Query(default=None),
    x_webhook_token: Optional[str] = Header(default=None),
):
    """
    Receives real-time bounce and spam/unsubscribe webhooks from send-only relays
    like Brevo or Resend, suppressing the lead and cancelling follow-ups cleanly.
    """
    auth_token = (token or x_webhook_token or "").strip()
    if not auth_token:
        raise HTTPException(status_code=401, detail="Missing webhook token (?token=... or X-Webhook-Token).")

    claims = decode_webhook_token(auth_token)
    workspace_id = str(claims.get("workspace_id") or "")
    if not workspace_id:
        raise HTTPException(status_code=401, detail="Invalid workspace webhook token.")

    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {exc}") from exc

    events = parse_email_event_payload(payload)
    if not events:
        return {"status": "ignored", "processed": 0}

    processed = 0
    async with get_db_connection(workspace_id) as conn:
        fallback_inbox_id = await conn.fetchval(
            "SELECT id FROM email_accounts WHERE workspace_id = $1::uuid ORDER BY created_at ASC LIMIT 1",
            workspace_id,
        )
        for email_l, classification, note in events:
            seq_status = "BOUNCED" if classification == "BOUNCE" else "UNSUBSCRIBED"
            sup_reason = "BOUNCED" if classification == "BOUNCE" else "UNSUBSCRIBED"

            async with conn.transaction():
                await conn.execute(
                    """
                    INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
                    VALUES ($1::uuid, $2, $3)
                    ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
                    """,
                    workspace_id,
                    email_l,
                    sup_reason,
                )
                lead_rows = await conn.fetch(
                    """
                    UPDATE leads
                    SET sequence_status = $3,
                        verification_status = CASE WHEN $3 = 'BOUNCED' THEN 'INVALID' ELSE verification_status END
                    WHERE workspace_id = $1::uuid AND lower(email) = $2
                    RETURNING id, campaign_id, assigned_inbox_id
                    """,
                    workspace_id,
                    email_l,
                    seq_status,
                )
                for lr in lead_rows:
                    await conn.execute(
                        """
                        UPDATE outreach_emails
                        SET status = 'CANCELLED'
                        WHERE lead_id = $1::uuid AND workspace_id = $2::uuid AND status IN ('QUEUED', 'DRAFT')
                        """,
                        str(lr["id"]),
                        workspace_id,
                    )
                    inbox_id = lr["assigned_inbox_id"] or fallback_inbox_id
                    if inbox_id:
                        await conn.execute(
                            """
                            INSERT INTO replies (
                                workspace_id, campaign_id, lead_id, email_account_id,
                                from_email, subject, body_snippet, classification, sentiment
                            )
                            VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, 'NEGATIVE')
                            """,
                            workspace_id,
                            str(lr["campaign_id"]),
                            str(lr["id"]),
                            str(inbox_id),
                            email_l,
                            f"[{classification}] Webhook Notification",
                            note,
                            classification,
                        )
            processed += 1

    return {"status": "ok", "processed": processed}


def parse_calcom_booking_payload(payload: Any) -> Tuple[str, str, str]:
    """Extracts (event_type, attendee_email, start_time) from a Cal.com webhook payload."""
    if not isinstance(payload, dict):
        return "", "", ""
    ev = str(payload.get("triggerEvent") or "").upper()
    data = payload.get("payload") if isinstance(payload.get("payload"), dict) else payload
    attendees = data.get("attendees") or []
    email_l = ""
    if isinstance(attendees, list) and attendees:
        email_l = str((attendees[0] or {}).get("email") or "").strip().lower()
    if not email_l:
        email_l = str(data.get("email") or "").strip().lower()
    start_time = str(data.get("startTime") or "")
    return ev, email_l, start_time


@router.post("/webhooks/calcom")
async def ingest_calcom_booking_webhook(
    request: Request,
    token: Optional[str] = Query(default=None),
    x_webhook_token: Optional[str] = Header(default=None),
):
    """
    Receives Cal.com BOOKING_CREATED webhooks, marks the matching prospect BOOKED,
    cancels remaining follow-ups automatically, and notifies workspace Slack/Discord webhooks.
    """
    auth_token = (token or x_webhook_token or "").strip()
    if not auth_token:
        raise HTTPException(status_code=401, detail="Missing webhook token (?token=... or X-Webhook-Token).")

    claims = decode_webhook_token(auth_token)
    workspace_id = str(claims.get("workspace_id") or "")
    if not workspace_id:
        raise HTTPException(status_code=401, detail="Invalid workspace webhook token.")

    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {exc}") from exc

    ev, attendee_email, start_time = parse_calcom_booking_payload(payload)
    if ev and ev not in ("BOOKING_CREATED", "BOOKING_RESCHEDULED"):
        return {"status": "ignored", "event": ev}
    if not attendee_email or "@" not in attendee_email:
        return {"status": "ignored", "reason": "no_attendee_email"}

    matched = 0
    ws_webhooks: List[Dict[str, Any]] = []
    async with get_db_connection(workspace_id) as conn:
        lead_rows = await conn.fetch(
            """
            UPDATE leads
            SET sequence_status = 'BOOKED'
            WHERE workspace_id = $1::uuid AND lower(email) = $2
            RETURNING id, campaign_id
            """,
            workspace_id,
            attendee_email,
        )
        for lr in lead_rows:
            matched += 1
            await conn.execute(
                """
                UPDATE outreach_emails
                SET status = 'CANCELLED'
                WHERE lead_id = $1::uuid AND workspace_id = $2::uuid AND status IN ('QUEUED', 'DRAFT')
                """,
                str(lr["id"]),
                workspace_id,
            )
        ws_row = await conn.fetchrow("SELECT outbound_webhooks FROM workspaces WHERE id = $1::uuid", workspace_id)
        if ws_row and ws_row["outbound_webhooks"]:
            raw_wh = ws_row["outbound_webhooks"]
            ws_webhooks = json.loads(raw_wh) if isinstance(raw_wh, str) else list(raw_wh)

    if matched and ws_webhooks:
        await dispatch_workspace_webhooks(
            ws_webhooks,
            "meeting.booked",
            {
                "title": f"Meeting Booked via Cal.com: {attendee_email}",
                "detail": f"Start Time: {start_time or 'Scheduled'}\nSequence automatically stopped for {matched} lead record(s).",
                "email": attendee_email,
            },
        )
    return {"status": "ok", "matched_leads": matched, "email": attendee_email}
