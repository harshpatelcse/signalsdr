from __future__ import annotations

import asyncio
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

import aiosmtplib
import dns.asyncresolver
import dns.exception

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")

DISPOSABLE_DOMAINS = {
    "mailinator.com",
    "guerrillamail.com",
    "guerrillamail.org",
    "tempmail.com",
    "temp-mail.org",
    "10minutemail.com",
    "yopmail.com",
    "trashmail.com",
    "sharklasers.com",
    "throwawaymail.com",
    "getnada.com",
    "dispostable.com",
    "maildrop.cc",
    "fakeinbox.com",
    "mintemail.com",
    "mohmal.com",
    "burnermail.io",
    "emailondeck.com",
}


async def lookup_mx_hosts(domain: str) -> List[str]:
    resolver = dns.asyncresolver.Resolver()
    resolver.timeout = 4.0
    resolver.lifetime = 5.0
    try:
        answers = await resolver.resolve(domain, "MX", lifetime=5.0)
        sorted_mx = sorted(answers, key=lambda r: int(r.preference))
        return [str(r.exchange).rstrip(".") for r in sorted_mx if str(r.exchange).strip(".")]
    except (dns.exception.DNSException, Exception):
        # Fallback RFC 5321 check: A record exists if no MX
        try:
            a_answers = await resolver.resolve(domain, "A", lifetime=4.0)
            if a_answers:
                return [domain]
        except Exception:
            pass
        return []


async def _smtp_rcpt_probe(mx_host: str, target_email: str, probe_domain: str) -> Tuple[str, str]:
    """
    Performs an unauthenticated SMTP RCPT TO handshake on port 25 without sending any message.
    Returns (status, detail): status in {'VALID', 'CATCH_ALL', 'INVALID', 'UNREACHABLE'}.
    """
    try:
        smtp = aiosmtplib.SMTP(hostname=mx_host, port=25, timeout=2.5, use_tls=False)
        await smtp.connect()
        await smtp.ehlo("verify.signalsdr.local")
        await smtp.mail("verify@signalsdr.local")

        # 1. Catch-all probe using a guaranteed bogus address
        bogus = f"signalsdr_nonexistent_{uuid.uuid4().hex[:10]}@{probe_domain}"
        bogus_code, _ = await smtp.rcpt(bogus)
        target_code, target_msg = await smtp.rcpt(target_email)
        try:
            await smtp.quit()
        except Exception:
            pass

        if 200 <= target_code < 300:
            if 200 <= bogus_code < 300:
                return "CATCH_ALL", f"MX {mx_host} accepted both target and catch-all probe ({target_code})"
            return "VALID", f"MX {mx_host} confirmed mailbox ({target_code})"
        if target_code in (550, 551, 552, 553, 554):
            return "INVALID", f"MX {mx_host} rejected recipient ({target_code} {target_msg})"
        return "CATCH_ALL", f"MX {mx_host} returned ambiguous code {target_code}"
    except Exception as exc:
        # Many residential/cloud networks block outbound TCP 25; record transparently
        return "UNREACHABLE", f"SMTP port 25 probe skipped/blocked ({type(exc).__name__})"


async def verify_email_address(email: str, perform_smtp_probe: bool = True) -> Dict[str, Any]:
    clean = (email or "").strip().lower()
    if not EMAIL_REGEX.match(clean):
        return {
            "email": clean,
            "status": "INVALID",
            "reason": "Invalid email syntax",
            "mx_hosts": [],
        }

    _, domain = clean.split("@", 1)
    if domain in DISPOSABLE_DOMAINS:
        return {
            "email": clean,
            "status": "INVALID",
            "reason": f"Disposable domain '{domain}' blocked",
            "mx_hosts": [],
        }

    mx_hosts = await lookup_mx_hosts(domain)
    if not mx_hosts:
        return {
            "email": clean,
            "status": "INVALID",
            "reason": f"No valid MX or A DNS record for '{domain}'",
            "mx_hosts": [],
        }

    if not perform_smtp_probe:
        return {
            "email": clean,
            "status": "VALID",
            "reason": "Syntax & MX verified",
            "mx_hosts": mx_hosts[:3],
        }

    probe_status, probe_detail = await _smtp_rcpt_probe(mx_hosts[0], clean, domain)
    if probe_status == "UNREACHABLE":
        return {
            "email": clean,
            "status": "VALID",
            "reason": f"Syntax & MX verified ({probe_detail})",
            "mx_hosts": mx_hosts[:3],
        }

    return {
        "email": clean,
        "status": probe_status,
        "reason": probe_detail,
        "mx_hosts": mx_hosts[:3],
    }


async def verify_email_batch(
    emails: List[str],
    concurrency: int = 10,
    perform_smtp_probe: bool = True,
) -> Dict[str, Dict[str, Any]]:
    sem = asyncio.Semaphore(concurrency)

    async def _run(em: str) -> Tuple[str, Dict[str, Any]]:
        async with sem:
            res = await verify_email_address(em, perform_smtp_probe=perform_smtp_probe)
            return em.strip().lower(), res

    pairs = await asyncio.gather(*[_run(e) for e in emails])
    return dict(pairs)
