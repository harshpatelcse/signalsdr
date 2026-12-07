from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.core.config import get_settings
from app.core.crypto import vault
from app.core.database import close_db_pool, get_pool, init_db_pool
from app.core.redis_client import close_redis, init_redis
from app.services.mailer import classify_reply_intent
from app.services.outbound_webhooks import dispatch_workspace_webhooks


async def worker_startup(ctx: Dict[str, Any]) -> None:
    await init_db_pool()
    await init_redis()


async def worker_shutdown(ctx: Dict[str, Any]) -> None:
    await close_redis()
    await close_db_pool()


async def get_workspace_byok(workspace_id: str) -> Dict[str, str]:
    pool = get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT byok_keys_encrypted FROM workspaces WHERE id = $1::uuid",
            workspace_id,
        )
        if row and row["byok_keys_encrypted"]:
            try:
                return vault.decrypt_dict(row["byok_keys_encrypted"])
            except Exception:
                return {}
    return {}


async def update_job_status(
    job_id: str,
    status: str,
    processed_items: Optional[int] = None,
    total_items: Optional[int] = None,
    result_meta: Optional[Dict[str, Any]] = None,
    error_message: Optional[str] = None,
) -> None:
    pool = get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            UPDATE background_jobs
            SET status = $2,
                processed_items = COALESCE($3, processed_items),
                total_items = COALESCE($4, total_items),
                result_meta = CASE WHEN $5::jsonb IS NOT NULL THEN $5::jsonb ELSE result_meta END,
                error_message = COALESCE($6, error_message),
                updated_at = now()
            WHERE id = $1::uuid
            """,
            job_id,
            status,
            processed_items,
            total_items,
            json.dumps(result_meta) if result_meta is not None else None,
            error_message,
        )


def compute_next_window_time(
    base_utc: datetime,
    schedule_window: Dict[str, Any],
    jitter_min_s: int = -90,
    jitter_max_s: int = 120,
    lead_timezone: Optional[str] = None,
) -> datetime:
    """
    Projects a UTC timestamp into the campaign's business-days / business-hours window
    (respecting recipient local timezone when available) and applies randomized jitter.
    """
    tz_name = (lead_timezone or "").strip() or schedule_window.get("tz") or "UTC"
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = timezone.utc

    allowed_days = set(int(d) for d in (schedule_window.get("days") or [1, 2, 3, 4, 5]))
    start_hour = int(schedule_window.get("start_hour") or 9)
    end_hour = int(schedule_window.get("end_hour") or 17)
    if end_hour <= start_hour:
        end_hour = min(start_hour + 8, 23)

    local_dt = base_utc.astimezone(tz)
    # Apply jitter first
    local_dt = local_dt + timedelta(seconds=random.randint(jitter_min_s, jitter_max_s))

    for _ in range(14):
        # Python weekday(): Mon=0..Sun=6 -> convert to ISO weekday Mon=1..Sun=7
        iso_day = local_dt.isoweekday()
        if iso_day not in allowed_days:
            local_dt = (local_dt + timedelta(days=1)).replace(
                hour=start_hour, minute=random.randint(0, 20), second=random.randint(0, 59), microsecond=0
            )
            continue

        if local_dt.hour < start_hour:
            local_dt = local_dt.replace(
                hour=start_hour, minute=random.randint(0, 25), second=random.randint(0, 59), microsecond=0
            )
            break

        if local_dt.hour >= end_hour:
            local_dt = (local_dt + timedelta(days=1)).replace(
                hour=start_hour, minute=random.randint(0, 25), second=random.randint(0, 59), microsecond=0
            )
            continue

        break

    return local_dt.astimezone(timezone.utc)


async def apply_inbound_message_event(
    workspace_id: str,
    inbox_id: str,
    from_email: str,
    subject: str,
    body_snippet: str,
    imap_message_id: str,
    in_reply_to: str,
    references: str,
    classification: str,
    bounced_email: Optional[str] = None,
) -> bool:
    """
    Atomically processes an incoming REPLY, UNSUBSCRIBE, BOUNCE, or OOO message:
    - Cancels all QUEUED follow-ups on REPLY / UNSUBSCRIBE / BOUNCE.
    - Adds BOUNCE / UNSUBSCRIBE targets to Global Suppression List.
    - Auto-pauses inbox if rolling bounce rate exceeds configured threshold (default 5%).
    Returns True if matched to a campaign lead.
    """
    pool = get_pool()
    settings = get_settings()
    target_email = (bounced_email or from_email).strip().lower()

    async with pool.acquire() as conn:
        async with conn.transaction():
            lead_row = None

            # 1. Try header match on In-Reply-To / References
            ref_tokens = [tok.strip() for tok in f"{in_reply_to} {references}".split() if "@" in tok]
            if ref_tokens:
                lead_row = await conn.fetchrow(
                    """
                    SELECT l.id, l.campaign_id, l.email
                    FROM outreach_emails oe
                    JOIN leads l ON l.id = oe.lead_id
                    WHERE oe.workspace_id = $1::uuid
                      AND oe.smtp_message_id = ANY($2::text[])
                    LIMIT 1
                    """,
                    workspace_id,
                    ref_tokens,
                )

            # 2. Fallback: match prospect email within workspace
            if not lead_row and target_email:
                lead_row = await conn.fetchrow(
                    """
                    SELECT id, campaign_id, email
                    FROM leads
                    WHERE workspace_id = $1::uuid
                      AND lower(email) = lower($2)
                    ORDER BY created_at DESC
                    LIMIT 1
                    """,
                    workspace_id,
                    target_email,
                )

            if not lead_row:
                return False

            lead_id = str(lead_row["id"])
            campaign_id = str(lead_row["campaign_id"])
            lead_email = str(lead_row["email"]).lower()

            # Prevent duplicate reply insertion on IMAP re-sync
            if imap_message_id:
                exists = await conn.fetchval(
                    "SELECT 1 FROM replies WHERE workspace_id = $1::uuid AND imap_message_id = $2 LIMIT 1",
                    workspace_id,
                    imap_message_id,
                )
                if exists:
                    return True

            intent_meta = classify_reply_intent(classification, subject, body_snippet)
            intent_label = intent_meta["intent_label"]
            ooo_return_at = intent_meta["ooo_return_at"]
            referral_email = intent_meta["referral_email"]
            auto_sentiment = (
                "POSITIVE"
                if intent_label in ("INTERESTED", "MEETING_REQUEST", "REFERRAL")
                else ("NEGATIVE" if intent_label in ("NOT_INTERESTED", "UNSUBSCRIBE", "BOUNCE") else None)
            )

            await conn.execute(
                """
                INSERT INTO replies (
                    workspace_id, campaign_id, lead_id, email_account_id,
                    from_email, subject, body_snippet, imap_message_id, classification,
                    sentiment, intent_label, ooo_return_at, referral_email
                )
                VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                """,
                workspace_id,
                campaign_id,
                lead_id,
                inbox_id,
                from_email,
                subject,
                body_snippet[:2000],
                imap_message_id,
                classification,
                auto_sentiment,
                intent_label,
                ooo_return_at,
                referral_email,
            )

            ws_hooks_row = await conn.fetchrow(
                "SELECT outbound_webhooks FROM workspaces WHERE id = $1::uuid",
                workspace_id,
            )
            ws_webhooks = []
            if ws_hooks_row and ws_hooks_row["outbound_webhooks"]:
                raw_wh = ws_hooks_row["outbound_webhooks"]
                ws_webhooks = json.loads(raw_wh) if isinstance(raw_wh, str) else list(raw_wh)

            if classification == "OOO":
                # Automatically postpone queued follow-ups until return date + 1 day when parsed
                if ooo_return_at is not None:
                    resume_at = ooo_return_at + timedelta(days=1)
                    await conn.execute(
                        """
                        UPDATE outreach_emails
                        SET scheduled_at = GREATEST(COALESCE(scheduled_at, $2), $2)
                        WHERE lead_id = $1::uuid AND status = 'QUEUED'
                        """,
                        lead_id,
                        resume_at,
                    )
                    await conn.execute(
                        "UPDATE leads SET snoozed_until = $2 WHERE id = $1::uuid",
                        lead_id,
                        resume_at,
                    )
                return True

            if classification == "BOUNCE":
                await conn.execute(
                    "UPDATE leads SET sequence_status = 'BOUNCED' WHERE id = $1::uuid",
                    lead_id,
                )
                await conn.execute(
                    """
                    UPDATE outreach_emails
                    SET status = 'BOUNCED'
                    WHERE lead_id = $1::uuid AND status = 'SENT'
                    """,
                    lead_id,
                )
                await conn.execute(
                    """
                    UPDATE outreach_emails
                    SET status = 'CANCELLED'
                    WHERE lead_id = $1::uuid AND status IN ('QUEUED', 'DRAFT')
                    """,
                    lead_id,
                )
                await conn.execute(
                    """
                    INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
                    VALUES ($1::uuid, $2, 'BOUNCED')
                    ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
                    """,
                    workspace_id,
                    lead_email,
                )
                # Check rolling bounce rate on this inbox (last 30 days)
                stats = await conn.fetchrow(
                    """
                    SELECT
                      COUNT(*) FILTER (WHERE status IN ('SENT', 'BOUNCED')) AS total_attempted,
                      COUNT(*) FILTER (WHERE status = 'BOUNCED') AS total_bounced
                    FROM outreach_emails
                    WHERE email_account_id = $1::uuid
                      AND created_at >= now() - interval '30 days'
                    """,
                    inbox_id,
                )
                attempted = int(stats["total_attempted"] or 0)
                bounced = int(stats["total_bounced"] or 0)
                if attempted >= 10 and (bounced / attempted) > settings.BOUNCE_AUTO_PAUSE_THRESHOLD:
                    await conn.execute(
                        "UPDATE email_accounts SET health_status = 'PAUSED' WHERE id = $1::uuid",
                        inbox_id,
                    )
                return True

            if classification == "UNSUBSCRIBE":
                await conn.execute(
                    "UPDATE leads SET sequence_status = 'UNSUBSCRIBED' WHERE id = $1::uuid",
                    lead_id,
                )
                await conn.execute(
                    """
                    UPDATE outreach_emails
                    SET status = 'CANCELLED'
                    WHERE lead_id = $1::uuid AND status IN ('QUEUED', 'DRAFT')
                    """,
                    lead_id,
                )
                await conn.execute(
                    """
                    INSERT INTO suppression_list (workspace_id, email_or_domain, reason)
                    VALUES ($1::uuid, $2, 'UNSUBSCRIBED')
                    ON CONFLICT (workspace_id, email_or_domain) DO NOTHING
                    """,
                    workspace_id,
                    lead_email,
                )
                return True

            # Default: Legitimate REPLY -> STOP-ON-REPLY GUARANTEE
            await conn.execute(
                "UPDATE leads SET sequence_status = 'REPLIED' WHERE id = $1::uuid",
                lead_id,
            )
            await conn.execute(
                """
                UPDATE outreach_emails
                SET status = 'CANCELLED'
                WHERE lead_id = $1::uuid AND status IN ('QUEUED', 'DRAFT')
                """,
                lead_id,
            )

    if ws_webhooks:
        ev_name = "reply.interested" if intent_label in ("INTERESTED", "MEETING_REQUEST", "REFERRAL") else "reply.received"
        await dispatch_workspace_webhooks(
            ws_webhooks,
            ev_name,
            {
                "title": f"{intent_label}: {from_email}",
                "detail": f"Subject: {subject}\nSnippet: {body_snippet[:260]}",
                "lead_id": lead_id,
                "campaign_id": campaign_id,
                "intent": intent_label,
                "referral_email": referral_email,
            },
        )
    return True
