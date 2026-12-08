from __future__ import annotations

import asyncio
import hashlib
import re
from typing import Any, Dict, List, Optional, Tuple

import aiosmtplib
import dns.asyncresolver
import dns.exception
import httpx

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")

DISPOSABLE_DOMAINS = {
    "mailinator.com", "guerrillamail.com", "guerrillamail.org", "guerrillamail.net",
    "guerrillamail.biz", "guerrillamail.de", "tempmail.com", "temp-mail.org",
    "temp-mail.io", "10minutemail.com", "10minutemail.net", "yopmail.com",
    "yopmail.fr", "yopmail.net", "trashmail.com", "trashmail.me", "trashmail.net",
    "sharklasers.com", "throwawaymail.com", "getnada.com", "dispostable.com",
    "maildrop.cc", "fakeinbox.com", "mintemail.com", "mohmal.com", "burnermail.io",
    "emailondeck.com", "mailnesia.com", "tempail.com", "tempr.email", "discard.email",
    "spamgourmet.com", "mytemp.email", "moakt.com", "nada.email", "inboxkitten.com",
    "crazymailing.com", "tempmailo.com", "tmpmail.org", "tmpmail.net", "mailcatch.com",
    "mintemail.com", "spam4.me", "grr.la", "pokemail.net", "trbvm.com", "harakirimail.com",
    "instant-mail.de", "wegwerfmail.de", "wegwerfmail.net", "einrot.com", "fleckens.hu",
    "gustr.com", "jourrapide.com", "rhyta.com", "superrito.com", "teleworm.us",
    "dayrep.com", "cuvox.de", "armyspy.com", "0-mail.com", "0815.ru", "10mail.org",
    "20minutemail.com", "33mail.com", "anonbox.net", "binkmail.com", "bobmail.info",
    "bofthew.com", "bugmenot.com", "chammy.info", "deadaddress.com", "despam.it",
    "devnullmail.com", "dodgit.com", "e4ward.com", "email60.com", "emailias.com",
    "emailinfive.com", "emailsensei.com", "emailtemporario.com.br", "filzmail.com",
    "fudgerub.com", "garliclife.com", "getairmail.com", "haltospam.com", "imails.info",
    "incognitomail.org", "jetable.org", "kasmail.com", "klzlk.com", "kurzepost.de",
    "lifebyfood.com", "lookugly.com", "lortemail.dk", "mailexpire.com", "mailfreeonline.com",
    "mailimate.com", "mailin8r.com", "mailinator2.com", "mailismagic.com", "mailmetrash.com",
    "mailmoat.com", "mailnull.com", "mailshell.com", "mailsiphon.com", "mailzilla.com",
    "mbx.cc", "meltmail.com", "messagebeamer.de", "mierdamail.com", "nobulk.com",
    "noclickemail.com", "nogmailspam.info", "nomail.xl.cx", "nomail2me.com", "nospam.ze.tc",
    "nospam4.us", "nospamfor.us", "nowmymail.com", "objectmail.com", "obobbo.com",
    "oneoffemail.com", "oopi.org", "ordinaryamerican.net", "owlpic.com", "pookmail.com",
    "proxymail.eu", "punkass.com", "putthisinyourspamdatabase.com", "quickinbox.com",
    "rcpt.at", "recode.me", "recursor.net", "regbypass.com", "safe-mail.net",
    "safersignup.de", "safetymail.info", "safetypost.de", "sandelf.de", "saynotospams.com",
    "selfdestructingmail.com", "sendspamhere.com", "shiftmail.com", "skeefmail.com",
    "slopsbox.com", "smellfear.com", "snakemail.com", "sneakemail.com", "sogetthis.com",
    "soodonims.com", "spam.la", "spamavert.com", "spambob.net", "spambog.com",
    "spambox.us", "spamcannon.net", "spamcero.com", "spamcon.org", "spamcorptastic.com",
    "spamcowboy.com", "spamday.com", "spamex.com", "spamfree24.org", "spamherelots.com",
    "spamhereplease.com", "spamhole.com", "spamify.com", "spaminator.de", "spamkill.info",
    "spaml.com", "spammotel.com", "spamobox.com", "spamspot.com", "spamthis.co.uk",
    "spamtroll.net", "speed.1s.fr", "suremail.info", "tempalias.com", "tempe-mail.com",
    "tempemail.biz", "tempemail.com", "tempemail.net", "tempinbox.co.uk", "tempinbox.com",
    "tempmail2.com", "tempmaildemo.com", "tempomail.fr", "temporaryemail.net",
    "temporaryforwarding.com", "temporaryinbox.com", "thanksnospam.info", "thankyou2010.com",
    "thisisnotmyrealemail.com", "trash-amil.com", "trash-mail.at", "trash-mail.com",
    "trash2009.com", "trashemail.de", "trashymail.com", "tyldd.com", "uggsrock.com",
    "upliftnow.com", "uplipht.com", "venompen.com", "veryrealemail.com", "viditag.com",
    "viewcastmedia.com", "webm4il.info", "wh4f.org", "whyspam.me", "willselfdestruct.com",
    "winemaven.info", "wronghead.com", "wuzupmail.net", "xagloo.com", "xemaps.com",
    "xents.com", "xmaily.com", "xoxy.net", "yep.it", "yogamaven.com", "yuurok.com",
    "zehnminutenmail.de", "zippymail.info", "zoemail.org",
}

_RUNTIME_DISPOSABLE_CACHE: set[str] = set()
_DISPOSABLE_CACHE_LOADED = False

ROLE_PREFIX_DEPARTMENTS: Dict[str, str] = {
    "info": "General",
    "contact": "General",
    "hello": "General",
    "hi": "General",
    "office": "General",
    "admin": "Operations",
    "administrator": "Operations",
    "support": "Support",
    "help": "Support",
    "helpdesk": "Support",
    "service": "Support",
    "customerservice": "Support",
    "billing": "Finance",
    "accounts": "Finance",
    "accounting": "Finance",
    "finance": "Finance",
    "invoices": "Finance",
    "ap": "Finance",
    "sales": "Sales",
    "bd": "Sales",
    "business": "Sales",
    "partnerships": "Sales",
    "partners": "Sales",
    "marketing": "Marketing",
    "growth": "Marketing",
    "media": "Marketing",
    "press": "Marketing",
    "pr": "Marketing",
    "events": "Marketing",
    "hr": "HR",
    "jobs": "HR",
    "careers": "HR",
    "recruiting": "HR",
    "recruitment": "HR",
    "talent": "HR",
    "people": "HR",
    "legal": "Legal",
    "privacy": "Legal",
    "compliance": "Legal",
    "security": "Security",
    "abuse": "Security",
    "postmaster": "IT",
    "hostmaster": "IT",
    "webmaster": "IT",
    "devops": "Engineering",
    "eng": "Engineering",
    "engineering": "Engineering",
    "tech": "Engineering",
    "it": "IT",
    "team": "General",
    "founders": "Executive",
    "leadership": "Executive",
    "exec": "Executive",
    "noreply": "System",
    "no-reply": "System",
    "donotreply": "System",
}


def classify_email_role(email: str) -> Dict[str, Any]:
    clean = (email or "").strip().lower()
    if "@" not in clean:
        return {"is_role": False, "department": None}
    local = clean.split("@", 1)[0]
    norm = re.sub(r"[^a-z-]", "", local)
    if norm in ROLE_PREFIX_DEPARTMENTS:
        return {"is_role": True, "department": ROLE_PREFIX_DEPARTMENTS[norm]}
    return {"is_role": False, "department": None}


def is_disposable_domain(domain: str) -> bool:
    d = (domain or "").strip().lower()
    return d in DISPOSABLE_DOMAINS or d in _RUNTIME_DISPOSABLE_CACHE


async def warm_disposable_domain_cache() -> int:
    """Optionally fetches the community disposable-email-domains list into memory once per process."""
    global _DISPOSABLE_CACHE_LOADED
    if _DISPOSABLE_CACHE_LOADED:
        return len(_RUNTIME_DISPOSABLE_CACHE)
    _DISPOSABLE_CACHE_LOADED = True
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get("https://disposable.github.io/disposable-email-domains/domains.txt")
            if resp.status_code == 200:
                lines = [ln.strip().lower() for ln in resp.text.splitlines() if ln.strip() and "." in ln]
                _RUNTIME_DISPOSABLE_CACHE.update(lines[:25000])
    except Exception:
        pass
    return len(_RUNTIME_DISPOSABLE_CACHE)


def fingerprint_mx_provider(mx_hosts: List[str]) -> Dict[str, Any]:
    joined = " ".join(mx_hosts or []).lower()
    provider = "Custom / Self-Hosted"
    if any(k in joined for k in ("aspmx.l.google.com", "google.com", "googlemail.com")):
        provider = "Google Workspace"
    elif any(k in joined for k in ("protection.outlook.com", "outlook.com", "hotmail.com")):
        provider = "Microsoft 365"
    elif "zoho" in joined:
        provider = "Zoho Mail"
    elif "protonmail" in joined or "proton.ch" in joined:
        provider = "Proton Mail"
    elif "fastmail" in joined or "messagingengine.com" in joined:
        provider = "Fastmail"
    elif "amazonses" in joined:
        provider = "Amazon SES"
    elif "emailsrvr.com" in joined:
        provider = "Rackspace"
    elif "yahoodns.net" in joined:
        provider = "Yahoo"

    gateway = None
    if "mimecast" in joined:
        gateway = "Mimecast"
    elif "pphosted.com" in joined or "proofpoint" in joined:
        gateway = "Proofpoint"
    elif "barracudanetworks" in joined:
        gateway = "Barracuda"
    elif "iphmx.com" in joined:
        gateway = "Cisco IronPort"

    return {
        "provider": provider,
        "has_secure_gateway": bool(gateway),
        "gateway": gateway,
    }


async def check_gravatar_exists(email: str) -> bool:
    digest = hashlib.md5(email.strip().lower().encode("utf-8")).hexdigest()
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(f"https://en.gravatar.com/{digest}.json")
            return resp.status_code == 200
    except Exception:
        return False


async def check_openpgp_exists(email: str) -> bool:
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(
                "https://keys.openpgp.org/vks/v1/by-email/" + email.strip().lower(),
                follow_redirects=True,
            )
            return resp.status_code == 200 and len(resp.text) > 40
    except Exception:
        return False


async def check_github_email_exists(email: str) -> bool:
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            resp = await client.get(
                "https://api.github.com/search/users",
                params={"q": f"{email.strip().lower()} in:email", "per_page": 1},
                headers={"User-Agent": "SignalSDR/2.0", "Accept": "application/vnd.github+json"},
            )
            if resp.status_code == 200:
                return int(resp.json().get("total_count") or 0) > 0
    except Exception:
        pass
    return False


async def lookup_mx_hosts(domain: str) -> List[str]:
    resolver = dns.asyncresolver.Resolver()
    resolver.timeout = 2.5
    resolver.lifetime = 3.0
    try:
        answers = await resolver.resolve(domain, "MX", lifetime=3.0)
        sorted_mx = sorted(answers, key=lambda r: int(r.preference))
        return [str(r.exchange).rstrip(".") for r in sorted_mx if str(r.exchange).strip(".")]
    except (dns.exception.DNSException, Exception):
        try:
            a_answers = await resolver.resolve(domain, "A", lifetime=2.5)
            if a_answers:
                return [domain]
        except Exception:
            pass
        return []


async def _smtp_rcpt_probe(mx_host: str, target_email: str, probe_domain: str) -> Tuple[str, str]:
    try:
        smtp = aiosmtplib.SMTP(hostname=mx_host, port=25, timeout=1.8, use_tls=False)
        await smtp.connect()
        await smtp.ehlo("verify.signalsdr.local")
        await smtp.mail("verify@signalsdr.local")

        import uuid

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
        return "UNREACHABLE", f"SMTP port 25 probe skipped/blocked ({type(exc).__name__})"


async def verify_email_address(
    email: str,
    perform_smtp_probe: bool = True,
    check_public_identity: bool = False,
) -> Dict[str, Any]:
    clean = (email or "").strip().lower()
    if not EMAIL_REGEX.match(clean):
        return {
            "email": clean,
            "status": "INVALID",
            "reason": "Invalid email syntax",
            "mx_hosts": [],
            "confidence": 0,
            "signals": {"syntax_ok": False},
        }

    _, domain = clean.split("@", 1)
    if is_disposable_domain(domain):
        return {
            "email": clean,
            "status": "INVALID",
            "reason": f"Disposable domain '{domain}' blocked",
            "mx_hosts": [],
            "confidence": 0,
            "signals": {"disposable": True},
        }

    role_info = classify_email_role(clean)
    if role_info["department"] == "System":
        return {
            "email": clean,
            "status": "INVALID",
            "reason": "System / no-reply address blocked",
            "mx_hosts": [],
            "confidence": 5,
            "signals": {"role_based": True, "department": "System"},
        }

    mx_hosts = await lookup_mx_hosts(domain)
    if not mx_hosts:
        return {
            "email": clean,
            "status": "INVALID",
            "reason": f"No valid MX or A DNS record for '{domain}'",
            "mx_hosts": [],
            "confidence": 0,
            "signals": {"mx_ok": False},
        }

    mx_meta = fingerprint_mx_provider(mx_hosts)
    signals: Dict[str, Any] = {
        "syntax_ok": True,
        "mx_ok": True,
        "mx_provider": mx_meta["provider"],
        "secure_gateway": mx_meta["gateway"],
        "is_role": role_info["is_role"],
        "department": role_info["department"],
        "gravatar": False,
        "openpgp": False,
        "github_public": False,
    }

    if check_public_identity:
        grav, pgp, gh = await asyncio.gather(
            check_gravatar_exists(clean),
            check_openpgp_exists(clean),
            check_github_email_exists(clean),
        )
        signals["gravatar"] = grav
        signals["openpgp"] = pgp
        signals["github_public"] = gh

    if not perform_smtp_probe:
        conf = 78 if not role_info["is_role"] else 52
        if signals["gravatar"] or signals["openpgp"] or signals["github_public"]:
            conf = 94
        return {
            "email": clean,
            "status": "VALID",
            "reason": "Syntax & MX verified" + (" + public profile proof" if conf >= 90 else ""),
            "mx_hosts": mx_hosts[:3],
            "confidence": conf,
            "signals": signals,
        }

    probe_status, probe_detail = await _smtp_rcpt_probe(mx_hosts[0], clean, domain)
    if probe_status == "UNREACHABLE":
        if not check_public_identity:
            # Lightweight port-443 check fallback when SMTP port 25 is blocked on cloud hosts
            grav, pgp = await asyncio.gather(check_gravatar_exists(clean), check_openpgp_exists(clean))
            signals["gravatar"] = grav
            signals["openpgp"] = pgp
        has_public_proof = bool(signals["gravatar"] or signals["openpgp"] or signals["github_public"])
        conf = 93 if has_public_proof else (48 if role_info["is_role"] else 72)
        extra = " + Port-443 public identity proof" if has_public_proof else ""
        return {
            "email": clean,
            "status": "VALID",
            "reason": f"Syntax & MX verified ({probe_detail}{extra})",
            "mx_hosts": mx_hosts[:3],
            "confidence": conf,
            "signals": signals,
        }

    conf = 96 if probe_status == "VALID" else (62 if probe_status == "CATCH_ALL" else 0)
    if role_info["is_role"] and probe_status == "VALID":
        conf = 75
    return {
        "email": clean,
        "status": probe_status,
        "reason": probe_detail,
        "mx_hosts": mx_hosts[:3],
        "confidence": conf,
        "signals": signals,
    }


async def verify_email_batch(
    emails: List[str],
    concurrency: int = 10,
    perform_smtp_probe: bool = True,
    check_public_identity: bool = False,
) -> Dict[str, Dict[str, Any]]:
    sem = asyncio.Semaphore(concurrency)

    async def _run(em: str) -> Tuple[str, Dict[str, Any]]:
        async with sem:
            res = await verify_email_address(
                em,
                perform_smtp_probe=perform_smtp_probe,
                check_public_identity=check_public_identity,
            )
            return em.strip().lower(), res

    pairs = await asyncio.gather(*[_run(e) for e in emails])
    return dict(pairs)


def generate_email_permutations(
    first_name: str,
    last_name: str,
    domain: str,
    known_domain_emails: Optional[List[str]] = None,
) -> List[Dict[str, str]]:
    """
    Generates corporate email permutations ranked by likelihood, prioritizing any
    naming pattern observed in already-known addresses for the same domain.
    """
    fn = re.sub(r"[^a-z0-9]", "", (first_name or "").strip().lower())
    ln = re.sub(r"[^a-z0-9]", "", (last_name or "").strip().lower())
    dom = re.sub(r"^https?://", "", (domain or "").strip().lower()).split("/")[0].lstrip("www.").lstrip("@")
    if not dom or "." not in dom or not fn:
        return []

    fi = fn[0]
    li = ln[0] if ln else ""

    candidates: List[Tuple[str, str]] = []
    if ln:
        candidates = [
            ("first.last", f"{fn}.{ln}@{dom}"),
            ("first", f"{fn}@{dom}"),
            ("flast", f"{fi}{ln}@{dom}"),
            ("f.last", f"{fi}.{ln}@{dom}"),
            ("first_last", f"{fn}_{ln}@{dom}"),
            ("firstl", f"{fn}{li}@{dom}"),
            ("first-last", f"{fn}-{ln}@{dom}"),
            ("last.first", f"{ln}.{fn}@{dom}"),
            ("last", f"{ln}@{dom}"),
            ("f_last", f"{fi}_{ln}@{dom}"),
        ]
    else:
        candidates = [("first", f"{fn}@{dom}")]

    observed_pattern: Optional[str] = None
    for known in known_domain_emails or []:
        k_clean = known.strip().lower()
        if "@" not in k_clean:
            continue
        k_local, k_dom = k_clean.split("@", 1)
        if k_dom != dom or classify_email_role(k_clean)["is_role"]:
            continue
        if "." in k_local:
            parts = k_local.split(".", 1)
            observed_pattern = "f.last" if len(parts[0]) == 1 else "first.last"
            break
        if "_" in k_local:
            observed_pattern = "first_last"
            break
        if len(k_local) >= 3:
            observed_pattern = "first"

    if observed_pattern:
        candidates.sort(key=lambda c: 0 if c[0] == observed_pattern else 1)

    seen = set()
    out: List[Dict[str, str]] = []
    for pat, addr in candidates:
        if addr in seen:
            continue
        seen.add(addr)
        out.append({"pattern": pat, "email": addr, "pattern_matched_from_domain": str(pat == observed_pattern).lower()})
    return out
