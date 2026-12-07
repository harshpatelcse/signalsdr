from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from arq import cron
from arq.connections import RedisSettings

from app.core.config import get_settings
from app.core.crypto import vault
from app.core.database import get_pool
from app.core.redis_client import (
    acquire_inbox_lock,
    get_daily_sent_count,
    get_redis,
    increment_daily_sent_count,
    release_inbox_lock,
)
from app.core.security import create_unsubscribe_token
from app.services.copy_qa import render_spintax
from app.services.mailer import (
    fetch_new_gmail_api_messages,
    fetch_new_imap_messages,
    fetch_new_microsoft_graph_messages,
    send_gmail_api_email,
    send_microsoft_graph_email,
    send_smtp_email,
)
from app.workers.shared import (
    apply_inbound_message_event,
    compute_next_window_time,
    worker_shutdown,
    worker_startup,
)


async def dispatch_due_emails(ctx: Dict[str, Any]) -> Dict[str, int]:
    """
    Runs every 60s on q_mail_io:
    - Queries idx_due_emails partial index (< 2ms even at millions of rows).
    - Acquires distributed Redis lock SET lock:inbox:{id} NX EX 240.
    - Enforces daily per-inbox caps via Redis INCR sent:{id}:{YYYY-MM-DD}.
    - Enforces sticky sender threading (Message-ID / In-Reply-To / References).
    - Schedules subsequent follow-up step with randomized jitter on success.
    """
    pool = get_pool()
    settings = get_settings()
    now_utc = datetime.now(timezone.utc)

    async with pool.acquire() as conn:
        due_rows = await conn.fetch(
            """
            SELECT oe.id, oe.workspace_id, oe.campaign_id, oe.lead_id, oe.step_number,
                   oe.email_account_id, oe.subject, oe.body_text,
                   c.status AS campaign_status, c.schedule_window, COALESCE(c.timezone_aware, true) AS timezone_aware,
                   l.email AS lead_email, l.sequence_status, COALESCE(l.lead_timezone, '') AS lead_timezone,
                   ea.email AS from_email, ea.sender_name, ea.smtp_host, ea.smtp_port,
                   ea.credentials_encrypted, ea.daily_limit, ea.health_status
            FROM outreach_emails oe
            JOIN campaigns c ON c.id = oe.campaign_id
            JOIN leads l ON l.id = oe.lead_id
            JOIN email_accounts ea ON ea.id = oe.email_account_id
            WHERE oe.status = 'QUEUED'
              AND oe.scheduled_at <= $1
            ORDER BY oe.scheduled_at ASC
            LIMIT 100
            """,
            now_utc,
        )

    sent_count = 0
    cancelled_count = 0
    deferred_count = 0

    for row in due_rows:
        email_id = str(row["id"])
        inbox_id = str(row["email_account_id"])
        lead_id = str(row["lead_id"])
        campaign_id = str(row["campaign_id"])
        workspace_id = str(row["workspace_id"])
        lead_email = str(row["lead_email"]).lower()
        lead_domain = lead_email.split("@", 1)[1] if "@" in lead_email else ""

        if row["campaign_status"] != "ACTIVE" or row["health_status"] != "ACTIVE":
            continue

        # Cancel immediately if lead already replied, bounced, or unsubscribed
        if row["sequence_status"] in ("REPLIED", "BOUNCED", "UNSUBSCRIBED"):
            async with pool.acquire() as conn:
                await conn.execute(
                    "UPDATE outreach_emails SET status = 'CANCELLED' WHERE id = $1::uuid AND status = 'QUEUED'",
                    email_id,
                )
            cancelled_count += 1
            continue

        # Check Global Suppression List before sending
        async with pool.acquire() as conn:
            suppressed = await conn.fetchval(
                """
                SELECT 1 FROM suppression_list
                WHERE workspace_id = $1::uuid
                  AND (lower(email_or_domain) = $2 OR lower(email_or_domain) = $3 OR lower(email_or_domain) = $4)
                LIMIT 1
                """,
                workspace_id,
                lead_email,
                lead_domain,
                f"@{lead_domain}",
            )
            if suppressed:
                await conn.execute(
                    "UPDATE outreach_emails SET status = 'CANCELLED' WHERE id = $1::uuid AND status = 'QUEUED'",
                    email_id,
                )
                cancelled_count += 1
                continue

        # Acquire per-inbox distributed Redis lock
        lock_token = await acquire_inbox_lock(inbox_id, ttl_seconds=240)
        if not lock_token:
            continue

        try:
            # Verify daily send cap
            daily_used = await get_daily_sent_count(inbox_id, now_utc)
            if daily_used >= int(row["daily_limit"] or settings.DEFAULT_DAILY_SEND_CAP):
                tomorrow = now_utc + timedelta(days=1)
                next_slot = compute_next_window_time(
                    tomorrow.replace(hour=9, minute=0, second=0, microsecond=0),
                    dict(row["schedule_window"] or {}),
                )
                async with pool.acquire() as conn:
                    await conn.execute(
                        "UPDATE outreach_emails SET scheduled_at = $2 WHERE id = $1::uuid AND status = 'QUEUED'",
                        email_id,
                        next_slot,
                    )
                deferred_count += 1
                continue

            # Atomic state transition QUEUED -> SENDING prevents worker-restart duplicates
            async with pool.acquire() as conn:
                claimed = await conn.fetchval(
                    """
                    UPDATE outreach_emails
                    SET status = 'SENDING'
                    WHERE id = $1::uuid AND status = 'QUEUED'
                    RETURNING id
                    """,
                    email_id,
                )
                if not claimed:
                    continue

                # Fetch thread parent Message-ID for sticky follow-up threading
                in_reply_to = None
                references = None
                if int(row["step_number"]) > 1:
                    prev_msgs = await conn.fetch(
                        """
                        SELECT smtp_message_id FROM outreach_emails
                        WHERE campaign_id = $1::uuid AND lead_id = $2::uuid
                          AND step_number < $3 AND smtp_message_id IS NOT NULL
                        ORDER BY step_number ASC
                        """,
                        campaign_id,
                        lead_id,
                        int(row["step_number"]),
                    )
                    ids = [str(m["smtp_message_id"]) for m in prev_msgs if m["smtp_message_id"]]
                    if ids:
                        in_reply_to = ids[-1]
                        references = " ".join(ids)

            creds = vault.decrypt_dict(row["credentials_encrypted"])
            unsub_token = create_unsubscribe_token(workspace_id, campaign_id, lead_id, lead_email)
            unsub_url = f"{settings.FRONTEND_URL.rstrip('/')}/unsubscribe/{unsub_token}"
            final_subject = render_spintax(row["subject"], seed=email_id)
            final_body = render_spintax(row["body_text"], seed=email_id)

            try:
                if creds.get("auth_type") == "oauth2_google":
                    smtp_message_id, updated_creds = await send_gmail_api_email(
                        creds=creds,
                        client_id=settings.GOOGLE_CLIENT_ID,
                        client_secret=settings.GOOGLE_CLIENT_SECRET,
                        from_email=row["from_email"],
                        sender_name=row["sender_name"],
                        to_email=lead_email,
                        subject=final_subject,
                        body_text=final_body,
                        unsubscribe_url=unsub_url,
                        in_reply_to=in_reply_to,
                        references=references,
                    )
                    if updated_creds != creds:
                        async with pool.acquire() as conn:
                            await conn.execute(
                                "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                                inbox_id,
                                vault.encrypt_dict(updated_creds),
                            )
                elif creds.get("auth_type") == "oauth2_microsoft":
                    smtp_message_id, updated_creds = await send_microsoft_graph_email(
                        creds=creds,
                        client_id=settings.MICROSOFT_CLIENT_ID,
                        client_secret=settings.MICROSOFT_CLIENT_SECRET,
                        from_email=row["from_email"],
                        sender_name=row["sender_name"],
                        to_email=lead_email,
                        subject=final_subject,
                        body_text=final_body,
                        unsubscribe_url=unsub_url,
                        in_reply_to=in_reply_to,
                        references=references,
                        tenant_id=settings.MICROSOFT_TENANT_ID,
                    )
                    if updated_creds != creds:
                        async with pool.acquire() as conn:
                            await conn.execute(
                                "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                                inbox_id,
                                vault.encrypt_dict(updated_creds),
                            )
                else:
                    smtp_message_id = await send_smtp_email(
                        smtp_host=row["smtp_host"],
                        smtp_port=int(row["smtp_port"]),
                        username=creds.get("username") or row["from_email"],
                        password=creds.get("password") or "",
                        from_email=row["from_email"],
                        sender_name=row["sender_name"],
                        to_email=lead_email,
                        subject=final_subject,
                        body_text=final_body,
                        unsubscribe_url=unsub_url,
                        in_reply_to=in_reply_to,
                        references=references,
                    )
                await increment_daily_sent_count(inbox_id, now_utc)

                async with pool.acquire() as conn:
                    async with conn.transaction():
                        await conn.execute(
                            """
                            UPDATE outreach_emails
                            SET status = 'SENT',
                                sent_at = now(),
                                smtp_message_id = $2,
                                in_reply_to = $3
                            WHERE id = $1::uuid
                            """,
                            email_id,
                            smtp_message_id,
                            in_reply_to,
                        )
                        await conn.execute(
                            """
                            UPDATE leads
                            SET sequence_status = 'IN_PROGRESS',
                                assigned_inbox_id = COALESCE(assigned_inbox_id, $2::uuid)
                            WHERE id = $1::uuid AND sequence_status = 'PENDING'
                            """,
                            lead_id,
                            inbox_id,
                        )

                        # Queue next follow-up step from exact same sticky inbox
                        next_step_num = int(row["step_number"]) + 1
                        next_email = await conn.fetchrow(
                            """
                            SELECT oe.id, ss.delay_days
                            FROM outreach_emails oe
                            LEFT JOIN sequence_steps ss
                              ON ss.campaign_id = oe.campaign_id AND ss.step_order = oe.step_number
                            WHERE oe.campaign_id = $1::uuid
                              AND oe.lead_id = $2::uuid
                              AND oe.step_number = $3
                              AND oe.status = 'DRAFT'
                            """,
                            campaign_id,
                            lead_id,
                            next_step_num,
                        )
                        if next_email:
                            delay_days = int(next_email["delay_days"] or 3)
                            lead_tz = row["lead_timezone"] if row["timezone_aware"] else None
                            next_at = compute_next_window_time(
                                now_utc + timedelta(days=delay_days),
                                dict(row["schedule_window"] or {}),
                                lead_timezone=lead_tz,
                            )
                            await conn.execute(
                                """
                                UPDATE outreach_emails
                                SET status = 'QUEUED',
                                    scheduled_at = $2,
                                    email_account_id = $3::uuid
                                WHERE id = $1::uuid AND status = 'DRAFT'
                                """,
                                str(next_email["id"]),
                                next_at,
                                inbox_id,
                            )
                        else:
                            await conn.execute(
                                """
                                UPDATE leads
                                SET sequence_status = 'COMPLETED'
                                WHERE id = $1::uuid AND sequence_status = 'IN_PROGRESS'
                                """,
                                lead_id,
                            )
                sent_count += 1
            except Exception as send_exc:
                err_str = str(send_exc)[:500]
                is_hard_bounce = any(code in err_str for code in ("550", "551", "552", "553", "554"))
                new_status = "BOUNCED" if is_hard_bounce else "FAILED"
                async with pool.acquire() as conn:
                    await conn.execute(
                        "UPDATE outreach_emails SET status = $2, error_log = $3 WHERE id = $1::uuid",
                        email_id,
                        new_status,
                        err_str,
                    )
                    if is_hard_bounce:
                        await conn.execute(
                            "UPDATE leads SET sequence_status = 'BOUNCED' WHERE id = $1::uuid",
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
        finally:
            await release_inbox_lock(inbox_id, lock_token)

    return {"sent": sent_count, "cancelled": cancelled_count, "deferred": deferred_count}


async def sync_single_inbox(inbox_row: Dict[str, Any]) -> Dict[str, Any]:
    pool = get_pool()
    settings = get_settings()
    inbox_id = str(inbox_row["id"])
    workspace_id = str(inbox_row["workspace_id"])
    creds = vault.decrypt_dict(inbox_row["credentials_encrypted"])

    if creds.get("auth_type") == "oauth2_google":
        highest_uid, messages, updated_creds = await fetch_new_gmail_api_messages(
            creds=creds,
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            last_synced_uid=int(inbox_row["last_synced_uid"] or 0),
            max_batch=40,
        )
        if updated_creds != creds:
            async with pool.acquire() as conn:
                await conn.execute(
                    "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                    inbox_id,
                    vault.encrypt_dict(updated_creds),
                )
    elif creds.get("auth_type") == "oauth2_microsoft":
        highest_uid, messages, updated_creds = await fetch_new_microsoft_graph_messages(
            creds=creds,
            client_id=settings.MICROSOFT_CLIENT_ID,
            client_secret=settings.MICROSOFT_CLIENT_SECRET,
            last_synced_uid=int(inbox_row["last_synced_uid"] or 0),
            max_batch=40,
            tenant_id=settings.MICROSOFT_TENANT_ID,
        )
        if updated_creds != creds:
            async with pool.acquire() as conn:
                await conn.execute(
                    "UPDATE email_accounts SET credentials_encrypted = $2 WHERE id = $1::uuid",
                    inbox_id,
                    vault.encrypt_dict(updated_creds),
                )
    else:
        imap_host_clean = str(inbox_row.get("imap_host") or "").strip().lower()
        if not imap_host_clean or imap_host_clean in ("none", "smtp-only"):
            return {"inbox_id": inbox_id, "fetched": 0, "matched": 0, "last_uid": 0, "note": "Send-only SMTP relay"}
        highest_uid, messages = await fetch_new_imap_messages(
            imap_host=inbox_row["imap_host"],
            imap_port=int(inbox_row["imap_port"]),
            username=creds.get("username") or inbox_row["email"],
            password=creds.get("password") or "",
            last_synced_uid=int(inbox_row["last_synced_uid"] or 0),
            max_batch=100,
        )

    matched = 0
    for msg in messages:
        ok = await apply_inbound_message_event(
            workspace_id=workspace_id,
            inbox_id=inbox_id,
            from_email=msg["from_email"],
            subject=msg["subject"],
            body_snippet=msg["body_snippet"],
            imap_message_id=msg["imap_message_id"],
            in_reply_to=msg["in_reply_to"],
            references=msg["references"],
            classification=msg["classification"],
            bounced_email=msg.get("bounced_email"),
        )
        if ok:
            matched += 1

    if highest_uid > int(inbox_row["last_synced_uid"] or 0):
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE email_accounts SET last_synced_uid = $2 WHERE id = $1::uuid",
                inbox_id,
                highest_uid,
            )

    return {"inbox_id": inbox_id, "fetched": len(messages), "matched": matched, "last_uid": highest_uid}


async def poll_active_inboxes(ctx: Dict[str, Any]) -> Dict[str, Any]:
    """
    Cursor-based IMAP polling every 5 minutes on active inboxes (linked to ACTIVE campaigns
    or sent mail within the last 14 days) in async batches of 50.
    """
    pool = get_pool()
    async with pool.acquire() as conn:
        inboxes = await conn.fetch(
            """
            SELECT DISTINCT ea.*
            FROM email_accounts ea
            WHERE ea.health_status IN ('ACTIVE', 'PAUSED')
              AND COALESCE(lower(ea.imap_host), '') NOT IN ('', 'none', 'smtp-only')
              AND (
                EXISTS (
                  SELECT 1 FROM campaigns c
                  WHERE c.workspace_id = ea.workspace_id
                    AND c.status = 'ACTIVE'
                    AND ea.id = ANY(c.assigned_inbox_ids)
                )
                OR EXISTS (
                  SELECT 1 FROM outreach_emails oe
                  WHERE oe.email_account_id = ea.id
                    AND oe.sent_at >= now() - interval '14 days'
                )
              )
            """
        )

    total_matched = 0
    errors: List[str] = []
    batch_size = 50
    for i in range(0, len(inboxes), batch_size):
        batch = inboxes[i : i + batch_size]
        results = await asyncio.gather(
            *[sync_single_inbox(dict(row)) for row in batch],
            return_exceptions=True,
        )
        for res in results:
            if isinstance(res, Exception):
                errors.append(str(res)[:200])
            elif isinstance(res, dict):
                total_matched += res.get("matched", 0)

    return {"polled_inboxes": len(inboxes), "matched_events": total_matched, "errors": errors}


WARMUP_TOPICS = [
    ("Quick sync on Q1 roadmap", "Hey, just confirming whether Thursday morning still works to review the sprint doc?"),
    ("Updated onboarding notes", "Thanks for sending over the draft — made two tiny edits on the timeline tab. Let me know what you think."),
    ("Re: Weekly metrics snapshot", "Looks solid on my end. Happy to walk through the conversion numbers tomorrow afternoon."),
    ("Follow-up on partner checklist", "Appreciate the quick turnaround! Checking if the team finalized the vendor list yet."),
]


async def run_warmup_cycle(ctx: Dict[str, Any]) -> Dict[str, int]:
    """
    Self-hosted cross-domain email warmup engine (inspired by darkzwarmer):
    - Only pairs inboxes belonging to the same workspace across DIFFERENT domains.
    - Follows a 28-day volume ramp (5 -> 35/day).
    - Never pollutes campaign outreach_emails or leads tables.
    """
    import random

    pool = get_pool()
    settings = get_settings()
    now_utc = datetime.now(timezone.utc)
    warmed = 0

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT * FROM email_accounts
            WHERE warmup_enabled = true AND health_status = 'ACTIVE'
            ORDER BY workspace_id, created_at ASC
            """
        )

    by_ws: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows:
        by_ws.setdefault(str(r["workspace_id"]), []).append(dict(r))

    for ws_id, acct_list in by_ws.items():
        if len(acct_list) < 2:
            continue
        for sender in acct_list:
            peers = [p for p in acct_list if str(p["domain"]).lower() != str(sender["domain"]).lower()]
            if not peers:
                continue
            started = sender.get("warmup_started_at") or now_utc
            days_active = max(1, (now_utc - started).days + 1)
            daily_target = min(35, 5 + int((days_active / 28) * 30))
            sender_id = str(sender["id"])
            used = await get_daily_sent_count(f"warmup:{sender_id}", now_utc)
            if used >= daily_target:
                continue

            peer = random.choice(peers)
            subj, body = random.choice(WARMUP_TOPICS)
            creds = vault.decrypt_dict(sender["credentials_encrypted"])
            try:
                if creds.get("auth_type") == "oauth2_google":
                    await send_gmail_api_email(
                        creds=creds,
                        client_id=settings.GOOGLE_CLIENT_ID,
                        client_secret=settings.GOOGLE_CLIENT_SECRET,
                        from_email=sender["email"],
                        sender_name=sender.get("sender_name"),
                        to_email=peer["email"],
                        subject=subj,
                        body_text=body,
                        include_unsubscribe_footer=False,
                    )
                elif creds.get("auth_type") == "oauth2_microsoft":
                    await send_microsoft_graph_email(
                        creds=creds,
                        client_id=settings.MICROSOFT_CLIENT_ID,
                        client_secret=settings.MICROSOFT_CLIENT_SECRET,
                        from_email=sender["email"],
                        sender_name=sender.get("sender_name"),
                        to_email=peer["email"],
                        subject=subj,
                        body_text=body,
                        include_unsubscribe_footer=False,
                        tenant_id=settings.MICROSOFT_TENANT_ID,
                    )
                else:
                    await send_smtp_email(
                        smtp_host=sender["smtp_host"],
                        smtp_port=int(sender["smtp_port"]),
                        username=creds.get("username") or sender["email"],
                        password=creds.get("password") or "",
                        from_email=sender["email"],
                        sender_name=sender.get("sender_name"),
                        to_email=peer["email"],
                        subject=subj,
                        body_text=body,
                        include_unsubscribe_footer=False,
                    )
                await increment_daily_sent_count(f"warmup:{sender_id}", now_utc)
                async with pool.acquire() as conn:
                    await conn.execute(
                        "UPDATE email_accounts SET warmup_day = $2, warmup_started_at = COALESCE(warmup_started_at, now()) WHERE id = $1::uuid",
                        sender_id,
                        min(28, days_active),
                    )
                warmed += 1
            except Exception:
                continue

    return {"warmed_messages": warmed}


async def poll_active_inboxes_with_warmup(ctx: Dict[str, Any]) -> Dict[str, Any]:
    res = await poll_active_inboxes(ctx)
    try:
        r = get_redis()
        if await r.set("warmup:tick:20m", "1", ex=1200, nx=True):
            warm_res = await run_warmup_cycle(ctx)
            res["warmup"] = warm_res
    except Exception:
        pass
    return res


async def sync_inbox_now_job(ctx: Dict[str, Any], inbox_id: str) -> Dict[str, Any]:
    pool = get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow("SELECT * FROM email_accounts WHERE id = $1::uuid", inbox_id)
    if not row:
        return {"error": "Inbox not found"}
    return await sync_single_inbox(dict(row))


class WorkerSettings:
    queue_name = "q_mail_io"
    functions = [dispatch_due_emails, poll_active_inboxes, poll_active_inboxes_with_warmup, run_warmup_cycle, sync_inbox_now_job]
    cron_jobs = [
        cron(dispatch_due_emails, second=0, run_at_startup=False),
        cron(poll_active_inboxes_with_warmup, minute={0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55}, second=15),
    ]
    on_startup = worker_startup
    on_shutdown = worker_shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().REDIS_URL)
    max_jobs = 30
    job_timeout = 180
