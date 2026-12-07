from __future__ import annotations

import email as std_email
import re
import uuid
from email.header import decode_header
from email.message import EmailMessage
from typing import Any, Dict, List, Optional, Tuple

import aioimaplib
import aiosmtplib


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

    # 2. Verify IMAP credentials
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
    unsubscribe_url: str,
    in_reply_to: Optional[str] = None,
    references: Optional[str] = None,
) -> str:
    """
    Sends a plain-text-first email with compliant headers and sticky threading.
    Returns generated RFC 5322 Message-ID.
    """
    domain = from_email.split("@", 1)[1] if "@" in from_email else "signalsdr.local"
    message_id = f"<{uuid.uuid4().hex}@{domain}>"

    msg = EmailMessage()
    msg["From"] = f"{sender_name} <{from_email}>" if sender_name else from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg["Message-ID"] = message_id
    msg["List-Unsubscribe"] = f"<{unsubscribe_url}>"
    msg["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"

    if in_reply_to:
        msg["In-Reply-To"] = in_reply_to
        msg["References"] = references or in_reply_to

    footer = f"\n\n---\nDon't want these emails? Reply STOP or unsubscribe here: {unsubscribe_url}"
    msg.set_content(body_text.rstrip() + footer, subtype="plain", charset="utf-8")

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

        parsed_messages.append(
            {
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
        )

    await imap.logout()
    return highest_uid, parsed_messages
