from __future__ import annotations

import base64
import email as std_email
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from email.header import decode_header
from email.message import EmailMessage
from typing import Any, Dict, List, Optional, Tuple

import aioimaplib
import aiosmtplib
import httpx


def _decode_mime_header(value: str | None) -> str:
    if not value:
        return ""
    parts = decode_header(value)
    decoded: List[str] = []
    for chunk, charset in parts:
        if isinstance(chunk, bytes):
            decoded.append(chunk.decode(charset or "utf-8", errors="replace"))
        else:
            decoded.append(str(chunk))
    return "".join(decoded).strip()


def classify_incoming_message(
    from_email: str,
    subject: str,
    body_text: str,
    headers: Dict[str, str],
) -> str:
    """
    Classifies incoming IMAP message into:
    - BOUNCE: DSN / mailer-daemon / 5xx delivery failure
    - OOO: Out-of-Office auto-responder (does NOT terminate valid prospect sequence)
    - UNSUBSCRIBE: Explicit STOP / unsubscribe opt-out request
    - REPLY: Legitimate human prospect reply (triggers immediate sequence stop)
    """
    from_l = from_email.lower()
    subj_l = subject.lower()
    body_l = body_text.lower()

    if (
        "mailer-daemon" in from_l
        or "postmaster@" in from_l
        or "delivery status notification" in subj_l
        or "undelivered mail" in subj_l
        or "mail delivery failed" in subj_l
        or "returned mail" in subj_l
        or "550 5.1.1" in body_l
        or "address not found" in body_l
    ):
        return "BOUNCE"

    auto_submitted = headers.get("auto-submitted", "").lower()
    x_autoreply = headers.get("x-autoreply", "").lower()
    precedence = headers.get("precedence", "").lower()
    if (
        (auto_submitted and auto_submitted != "no")
        or x_autoreply in ("yes", "1", "true")
        or precedence in ("bulk", "auto_reply", "junk")
        or any(
            kw in subj_l or kw in body_l[:350]
            for kw in (
                "out of office",
                "automatic reply",
                "auto-reply",
                "away from the office",
                "on vacation",
                "parental leave",
            )
        )
    ):
        return "OOO"

    first_line = (body_l.strip().splitlines() or [""])[0].strip()
    if (
        first_line in ("stop", "stop.", "unsubscribe", "opt out", "remove", "remove me")
        or any(
            phrase in body_l[:300]
            for phrase in ("unsubscribe me", "remove me from your list", "please stop emailing", "take me off your list")
        )
    ):
        return "UNSUBSCRIBE"

    return "REPLY"


_MONTH_MAP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}
_WEEKDAY_MAP = {
    "monday": 0, "mon": 0, "tuesday": 1, "tue": 1, "wednesday": 2, "wed": 2,
    "thursday": 3, "thu": 3, "friday": 4, "fri": 4, "saturday": 5, "sat": 5, "sunday": 6, "sun": 6,
}


def extract_ooo_return_date(body_text: str, now_utc: Optional[datetime] = None) -> Optional[datetime]:
    """
    Parses common Out-of-Office return dates ("returning Dec 18", "back on Monday", "until 12/20/2026")
    so SignalSDR automatically resumes follow-ups right after the prospect returns.
    """
    ref = now_utc or datetime.now(timezone.utc)
    txt = (body_text or "")[:1200].lower()

    # 1. Explicit ISO or numeric date after until/back/return
    m_iso = re.search(r"(?:until|back|return(?:ing)?|through|thru|on)\s+(\d{4})-(\d{1,2})-(\d{1,2})", txt)
    if m_iso:
        try:
            return datetime(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3)), 9, 0, tzinfo=timezone.utc)
        except ValueError:
            pass

    m_slash = re.search(r"(?:until|back|return(?:ing)?|through|thru|on)\s+(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?", txt)
    if m_slash:
        try:
            m1, d1 = int(m_slash.group(1)), int(m_slash.group(2))
            yr = int(m_slash.group(3)) if m_slash.group(3) else ref.year
            if yr < 100:
                yr += 2000
            cand = datetime(yr, m1, d1, 9, 0, tzinfo=timezone.utc)
            if cand < ref and not m_slash.group(3):
                cand = cand.replace(year=yr + 1)
            return cand
        except ValueError:
            pass

    # 2. Month name + day ("returning Dec 18", "until January 5")
    month_pat = "|".join(_MONTH_MAP.keys())
    m_mon = re.search(rf"(?:until|back|return(?:ing)?|through|thru|on)?\s*\b({month_pat})\b\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s*(\d{{4}}))?", txt)
    if m_mon:
        try:
            mon = _MONTH_MAP[m_mon.group(1)]
            day = int(m_mon.group(2))
            yr = int(m_mon.group(3)) if m_mon.group(3) else ref.year
            cand = datetime(yr, mon, day, 9, 0, tzinfo=timezone.utc)
            if cand < ref - timedelta(days=1) and not m_mon.group(3):
                cand = cand.replace(year=yr + 1)
            return cand
        except ValueError:
            pass

    # 3. Weekday ("back on Monday")
    wd_pat = "|".join(_WEEKDAY_MAP.keys())
    m_wd = re.search(rf"(?:back|return(?:ing)?|until|on)\s+(?:next\s+)?\b({wd_pat})\b", txt)
    if m_wd:
        target_wd = _WEEKDAY_MAP[m_wd.group(1)]
        delta = (target_wd - ref.weekday()) % 7
        if delta == 0:
            delta = 7
        return (ref + timedelta(days=delta)).replace(hour=9, minute=0, second=0, microsecond=0)

    return None


def classify_reply_intent(classification: str, subject: str, body_text: str) -> Dict[str, Any]:
    """
    Granular zero-cost intent classification for inbound replies:
    INTERESTED | MEETING_REQUEST | REFERRAL | TIMING_DEFER | OBJECTION | NOT_INTERESTED | OOO | UNSUBSCRIBE | BOUNCE | GENERAL
    """
    if classification in ("OOO", "UNSUBSCRIBE", "BOUNCE"):
        ooo_dt = extract_ooo_return_date(body_text) if classification == "OOO" else None
        return {
            "intent_label": classification,
            "ooo_return_at": ooo_dt,
            "referral_email": "",
        }

    low = f"{subject} {body_text[:1000]}".lower()
    # Check referral first ("reach out to john@acme.com" / "looping in")
    emails_in_body = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", body_text[:1200])
    if any(k in low for k in ("right person", "reach out to", "speak with", "looping in", "cc'ing", "forwarding", "handle this", "contact my colleague")) and emails_in_body:
        return {"intent_label": "REFERRAL", "ooo_return_at": None, "referral_email": emails_in_body[0].lower()}

    if any(k in low for k in ("calendar", "calendly", "cal.com", "schedule", "book a time", "thursday", "tuesday", "next week work", "15 min", "10 min", "call")):
        if not any(neg in low for neg in ("no thanks", "not interested", "don't need", "pass for now")):
            return {"intent_label": "MEETING_REQUEST", "ooo_return_at": None, "referral_email": ""}

    if any(k in low for k in ("sounds interesting", "interested", "tell me more", "send more info", "let's chat", "worth a look", "happy to connect", "love to learn")):
        return {"intent_label": "INTERESTED", "ooo_return_at": None, "referral_email": ""}

    if any(k in low for k in ("next quarter", "q1", "q2", "q3", "q4", "few months", "circle back", "reach back out", "not a priority right now", "later this year")):
        return {"intent_label": "TIMING_DEFER", "ooo_return_at": None, "referral_email": ""}

    if any(k in low for k in ("too expensive", "no budget", "already use", "already using", "in-house", "competitor")):
        return {"intent_label": "OBJECTION", "ooo_return_at": None, "referral_email": ""}

    if any(k in low for k in ("not interested", "no thanks", "no thank you", "please pass", "don't need this")):
        return {"intent_label": "NOT_INTERESTED", "ooo_return_at": None, "referral_email": ""}

    return {"intent_label": "GENERAL", "ooo_return_at": None, "referral_email": ""}


def extract_bounced_recipient(body_text: str) -> Optional[str]:
    patterns = [
        r"Final-Recipient:\s*rfc822;\s*([^\s<>]+@[^\s<>]+)",
        r"Original-Recipient:\s*rfc822;\s*([^\s<>]+@[^\s<>]+)",
        r"delivering your message to\s+([^\s<>]+@[^\s<>]+)",
        r"<([^\s<>]+@[^\s<>]+)>:\s*(?:550|551|552|553|554|host|user unknown)",
    ]
    for pat in patterns:
        m = re.search(pat, body_text, re.IGNORECASE)
        if m:
            return m.group(1).strip().lower()
    return None


async def verify_smtp_imap_login(
    smtp_host: str,
    smtp_port: int,
    imap_host: str,
    imap_port: int,
    username: str,
    password: str,
) -> Tuple[bool, str]:
    # 1. Verify SMTP credentials
    try:
        use_tls = smtp_port == 465
        smtp = aiosmtplib.SMTP(hostname=smtp_host, port=smtp_port, use_tls=use_tls, timeout=12.0)
        await smtp.connect()
        if not use_tls:
            try:
                await smtp.starttls()
            except Exception:
                pass
        await smtp.login(username, password)
        await smtp.quit()
    except Exception as exc:
        return False, f"SMTP login failed ({smtp_host}:{smtp_port}): {exc}"

    # 2. Verify IMAP credentials (skip for send-only relays like Brevo / Resend)
    imap_clean = (imap_host or "").strip().lower()
    if not imap_clean or imap_clean in ("none", "smtp-only"):
        return True, "SMTP verified successfully (send-only relay mode)"

    try:
        imap = aioimaplib.IMAP4_SSL(host=imap_host, port=imap_port, timeout=12.0)
        await imap.wait_hello_from_server()
        res = await imap.login(username, password)
        if res.result != "OK":
            return False, f"IMAP login rejected ({imap_host}:{imap_port}): {res.lines}"
        await imap.select("INBOX")
        await imap.logout()
    except Exception as exc:
        return False, f"IMAP login failed ({imap_host}:{imap_port}): {exc}"

    return True, "SMTP and IMAP verified successfully"


def _build_outreach_email_message(
    from_email: str,
    sender_name: Optional[str],
    to_email: str,
    subject: str,
    body_text: str,
    unsubscribe_url: str = "",
    in_reply_to: Optional[str] = None,
    references: Optional[str] = None,
    include_unsubscribe_footer: bool = True,
) -> Tuple[str, EmailMessage]:
    domain = from_email.split("@", 1)[1] if "@" in from_email else "signalsdr.local"
    message_id = f"<{uuid.uuid4().hex}@{domain}>"

    msg = EmailMessage()
    msg["From"] = f"{sender_name} <{from_email}>" if sender_name else from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg["Message-ID"] = message_id
    if unsubscribe_url:
        msg["List-Unsubscribe"] = f"<{unsubscribe_url}>"
        msg["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

    if in_reply_to:
        msg["In-Reply-To"] = in_reply_to
        msg["References"] = references or in_reply_to

    body = body_text.rstrip()
    if include_unsubscribe_footer and unsubscribe_url:
        body += f"\n\n---\nDon't want these emails? Reply STOP or unsubscribe here: {unsubscribe_url}"
    msg.set_content(body, subtype="plain", charset="utf-8")
    return message_id, msg


async def send_smtp_email(
    smtp_host: str,
    smtp_port: int,
    username: str,
    password: str,
    from_email: str,
    sender_name: Optional[str],
    to_email: str,
    subject: str,
    body_text: str,
    unsubscribe_url: str = "",
    in_reply_to: Optional[str] = None,
    references: Optional[str] = None,
    include_unsubscribe_footer: bool = True,
) -> str:
    """
    Sends a plain-text-first email with compliant headers and sticky threading.
    Returns generated RFC 5322 Message-ID.
    """
    message_id, msg = _build_outreach_email_message(
        from_email=from_email,
        sender_name=sender_name,
        to_email=to_email,
        subject=subject,
        body_text=body_text,
        unsubscribe_url=unsubscribe_url,
        in_reply_to=in_reply_to,
        references=references,
        include_unsubscribe_footer=include_unsubscribe_footer,
    )

    use_tls = smtp_port == 465
    smtp = aiosmtplib.SMTP(hostname=smtp_host, port=smtp_port, use_tls=use_tls, timeout=20.0)
    await smtp.connect()
    if not use_tls:
        try:
            await smtp.starttls()
        except Exception:
            pass
    await smtp.login(username, password)
    await smtp.send_message(msg)
    await smtp.quit()
    return message_id


async def _ensure_google_access_token(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
) -> Tuple[str, Dict[str, Any]]:
    access_token = str(creds.get("access_token") or "")
    expires_at = float(creds.get("expires_at") or 0)
    refresh_token = str(creds.get("refresh_token") or "")

    if access_token and time.time() < (expires_at - 60):
        return access_token, creds
    if not refresh_token:
        raise RuntimeError("Missing Google OAuth refresh token; reconnect Gmail in Connected Emails.")
    if not client_id or not client_secret:
        raise RuntimeError("Google OAuth client credentials are not configured on the API server.")

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Google OAuth refresh failed ({resp.status_code}): {resp.text[:200]}")
        tok = resp.json()

    new_token = str(tok.get("access_token") or "")
    if not new_token:
        raise RuntimeError("Google OAuth refresh returned no access_token.")
    updated = {
        **creds,
        "access_token": new_token,
        "expires_at": int(time.time() + int(tok.get("expires_in") or 3500)),
    }
    return new_token, updated


async def send_gmail_api_email(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
    from_email: str,
    sender_name: Optional[str],
    to_email: str,
    subject: str,
    body_text: str,
    unsubscribe_url: str = "",
    in_reply_to: Optional[str] = None,
    references: Optional[str] = None,
    include_unsubscribe_footer: bool = True,
) -> Tuple[str, Dict[str, Any]]:
    """Sends a compliant plain-text email via Gmail REST API using OAuth2 without an App Password."""
    access_token, updated_creds = await _ensure_google_access_token(creds, client_id, client_secret)
    message_id, msg = _build_outreach_email_message(
        from_email=from_email,
        sender_name=sender_name,
        to_email=to_email,
        subject=subject,
        body_text=body_text,
        unsubscribe_url=unsubscribe_url,
        in_reply_to=in_reply_to,
        references=references,
        include_unsubscribe_footer=include_unsubscribe_footer,
    )
    raw_b64 = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            headers={"Authorization": f"Bearer {access_token}"},
            json={"raw": raw_b64},
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Gmail API send failed ({resp.status_code}): {resp.text[:250]}")
    return message_id, updated_creds


async def _ensure_microsoft_access_token(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
    tenant_id: str = "common",
) -> Tuple[str, Dict[str, Any]]:
    access_token = str(creds.get("access_token") or "")
    expires_at = float(creds.get("expires_at") or 0)
    refresh_token = str(creds.get("refresh_token") or "")

    if access_token and time.time() < (expires_at - 60):
        return access_token, creds
    if not refresh_token:
        raise RuntimeError("Missing Microsoft OAuth refresh token; reconnect Outlook/M365 in Connected Emails.")
    if not client_id or not client_secret:
        raise RuntimeError("Microsoft OAuth client credentials are not configured on the API server.")

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(
            f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token",
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
                "scope": "offline_access User.Read Mail.Send Mail.Read",
            },
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Microsoft OAuth refresh failed ({resp.status_code}): {resp.text[:200]}")
        tok = resp.json()

    new_token = str(tok.get("access_token") or "")
    if not new_token:
        raise RuntimeError("Microsoft OAuth refresh returned no access_token.")
    updated = {
        **creds,
        "access_token": new_token,
        "refresh_token": str(tok.get("refresh_token") or refresh_token),
        "expires_at": int(time.time() + int(tok.get("expires_in") or 3500)),
    }
    return new_token, updated


async def send_microsoft_graph_email(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
    from_email: str,
    sender_name: Optional[str],
    to_email: str,
    subject: str,
    body_text: str,
    unsubscribe_url: str = "",
    in_reply_to: Optional[str] = None,
    references: Optional[str] = None,
    include_unsubscribe_footer: bool = True,
    tenant_id: str = "common",
) -> Tuple[str, Dict[str, Any]]:
    """Sends a compliant plain-text email via Microsoft Graph API using OAuth2."""
    access_token, updated_creds = await _ensure_microsoft_access_token(creds, client_id, client_secret, tenant_id=tenant_id)
    domain = from_email.split("@", 1)[1] if "@" in from_email else "outlook.com"
    message_id = f"<{uuid.uuid4().hex}@{domain}>"
    body = body_text.rstrip()
    if include_unsubscribe_footer and unsubscribe_url:
        body += f"\n\n---\nDon't want these emails? Reply STOP or unsubscribe here: {unsubscribe_url}"

    internet_headers = [{"name": "X-SignalSDR-Message-ID", "value": message_id}]
    if unsubscribe_url:
        internet_headers.append({"name": "List-Unsubscribe", "value": f"<{unsubscribe_url}>"})
        internet_headers.append({"name": "List-Unsubscribe-Post", "value": "List-Unsubscribe=One-Click"})
    if in_reply_to:
        internet_headers.append({"name": "In-Reply-To", "value": in_reply_to})
    if references or in_reply_to:
        internet_headers.append({"name": "References", "value": references or in_reply_to})

    payload = {
        "message": {
            "subject": subject,
            "body": {"contentType": "Text", "content": body},
            "toRecipients": [{"emailAddress": {"address": to_email}}],
            "internetMessageHeaders": internet_headers,
        },
        "saveToSentItems": True,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            "https://graph.microsoft.com/v1.0/me/sendMail",
            headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
            json=payload,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Microsoft Graph send failed ({resp.status_code}): {resp.text[:250]}")
    return message_id, updated_creds


async def fetch_new_microsoft_graph_messages(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
    last_synced_uid: int = 0,
    max_batch: int = 40,
    tenant_id: str = "common",
) -> Tuple[int, List[Dict[str, Any]], Dict[str, Any]]:
    """Polls Microsoft Graph Inbox messages incrementally by Unix timestamp cursor."""
    access_token, updated_creds = await _ensure_microsoft_access_token(creds, client_id, client_secret, tenant_id=tenant_id)
    highest_ts = int(last_synced_uid or 0)
    parsed_messages: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            "https://graph.microsoft.com/v1.0/me/mailFolders/Inbox/messages",
            headers={"Authorization": f"Bearer {access_token}", "Prefer": 'outlook.body-content-type="text"'},
            params={
                "$top": min(max_batch, 40),
                "$orderby": "receivedDateTime desc",
                "$select": "id,subject,from,receivedDateTime,internetMessageId,bodyPreview,body",
            },
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Microsoft Graph list failed ({resp.status_code}): {resp.text[:200]}")

        for item in resp.json().get("value") or []:
            rec_iso = str(item.get("receivedDateTime") or "")
            try:
                ts = int(datetime.fromisoformat(rec_iso.replace("Z", "+00:00")).timestamp())
            except Exception:
                ts = int(time.time())
            if ts <= last_synced_uid:
                continue
            highest_ts = max(highest_ts, ts)
            from_addr = str(((item.get("from") or {}).get("emailAddress") or {}).get("address") or "").lower()
            subj = str(item.get("subject") or "")
            body_txt = str(((item.get("body") or {}).get("content")) or item.get("bodyPreview") or "")
            cls = classify_incoming_message(from_addr, subj, body_txt, {})
            bounced_em = extract_bounced_recipient(body_txt) if cls == "BOUNCE" else None
            parsed_messages.append(
                {
                    "uid": ts,
                    "from_email": from_addr,
                    "subject": subj,
                    "body_snippet": body_txt.strip()[:2000],
                    "imap_message_id": str(item.get("internetMessageId") or item.get("id") or ""),
                    "in_reply_to": "",
                    "references": "",
                    "classification": cls,
                    "bounced_email": bounced_em,
                }
            )
    return highest_ts, parsed_messages, updated_creds


def _parse_raw_email_bytes(uid: int, raw_bytes: bytes) -> Dict[str, Any]:
    msg = std_email.message_from_bytes(raw_bytes)
    from_raw = _decode_mime_header(msg.get("From"))
    email_match = re.search(r"([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})", from_raw)
    from_email = email_match.group(1).lower() if email_match else from_raw.lower()
    subject = _decode_mime_header(msg.get("Subject"))
    in_reply_to = (msg.get("In-Reply-To") or "").strip()
    references = (msg.get("References") or "").strip()
    msg_id = (msg.get("Message-ID") or "").strip()

    body_text = ""
    if msg.is_multipart():
        for p in msg.walk():
            if p.get_content_type() == "text/plain" and "attachment" not in str(p.get("Content-Disposition") or ""):
                payload = p.get_payload(decode=True) or b""
                body_text = payload.decode(p.get_content_charset() or "utf-8", errors="replace")
                break
    else:
        payload = msg.get_payload(decode=True) or b""
        body_text = payload.decode(msg.get_content_charset() or "utf-8", errors="replace")

    hdrs = {
        "auto-submitted": str(msg.get("Auto-Submitted") or ""),
        "x-autoreply": str(msg.get("X-Autoreply") or ""),
        "precedence": str(msg.get("Precedence") or ""),
    }
    classification = classify_incoming_message(from_email, subject, body_text, hdrs)
    bounced_email = extract_bounced_recipient(body_text) if classification == "BOUNCE" else None

    return {
        "uid": uid,
        "from_email": from_email,
        "subject": subject,
        "body_snippet": body_text.strip()[:2000],
        "imap_message_id": msg_id,
        "in_reply_to": in_reply_to,
        "references": references,
        "classification": classification,
        "bounced_email": bounced_email,
    }


async def fetch_new_gmail_api_messages(
    creds: Dict[str, Any],
    client_id: str,
    client_secret: str,
    last_synced_uid: int = 0,
    max_batch: int = 40,
) -> Tuple[int, List[Dict[str, Any]], Dict[str, Any]]:
    access_token, updated_creds = await _ensure_google_access_token(creds, client_id, client_secret)
    headers = {"Authorization": f"Bearer {access_token}"}
    query = "in:inbox -from:me"
    highest_ts = int(last_synced_uid or 0)
    parsed_messages: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        list_resp = await client.get(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages",
            headers=headers,
            params={"q": query, "maxResults": min(max_batch, 40)},
        )
        if list_resp.status_code >= 400:
            raise RuntimeError(f"Gmail API list failed ({list_resp.status_code}): {list_resp.text[:200]}")
        items = list_resp.json().get("messages") or []
        for item in items:
            mid = item.get("id")
            if not mid:
                continue
            msg_resp = await client.get(
                f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{mid}",
                headers=headers,
                params={"format": "raw"},
            )
            if msg_resp.status_code >= 400:
                continue
            mdata = msg_resp.json()
            ts = int(mdata.get("internalDate") or 0) // 1000
            if ts <= last_synced_uid:
                continue
            raw_b64 = mdata.get("raw") or ""
            if not raw_b64:
                continue
            padded = raw_b64 + "=" * (-len(raw_b64) % 4)
            raw_bytes = base64.urlsafe_b64decode(padded)
            highest_ts = max(highest_ts, ts)
            parsed_messages.append(_parse_raw_email_bytes(ts, raw_bytes))

    return highest_ts, parsed_messages, updated_creds


async def fetch_new_imap_messages(
    imap_host: str,
    imap_port: int,
    username: str,
    password: str,
    last_synced_uid: int = 0,
    max_batch: int = 100,
) -> Tuple[int, List[Dict[str, Any]]]:
    """
    Cursor-based IMAP polling: fetches only UIDs > last_synced_uid.
    Returns (new_last_uid, parsed_messages).
    """
    imap = aioimaplib.IMAP4_SSL(host=imap_host, port=imap_port, timeout=20.0)
    await imap.wait_hello_from_server()
    login_res = await imap.login(username, password)
    if login_res.result != "OK":
        raise RuntimeError(f"IMAP login failed: {login_res.lines}")

    await imap.select("INBOX")
    search_criteria = f"UID {int(last_synced_uid) + 1}:*"
    search_res = await imap.uid_search(search_criteria)
    if search_res.result != "OK" or not search_res.lines:
        await imap.logout()
        return last_synced_uid, []

    raw_uids = search_res.lines[0].decode("utf-8", errors="ignore") if isinstance(search_res.lines[0], bytes) else str(search_res.lines[0])
    uids = [int(u) for u in raw_uids.split() if u.isdigit() and int(u) > last_synced_uid]
    if not uids:
        await imap.logout()
        return last_synced_uid, []

    uids = sorted(uids)[:max_batch]
    highest_uid = max(uids)
    parsed_messages: List[Dict[str, Any]] = []

    for uid in uids:
        fetch_res = await imap.uid("fetch", str(uid), "(RFC822)")
        if fetch_res.result != "OK":
            continue
        raw_bytes = b""
        for part in fetch_res.lines:
            if isinstance(part, (bytes, bytearray)) and len(part) > 50:
                raw_bytes = bytes(part)
                break
        if not raw_bytes:
            continue

        parsed_messages.append(_parse_raw_email_bytes(uid, raw_bytes))

    await imap.logout()
    return highest_uid, parsed_messages
