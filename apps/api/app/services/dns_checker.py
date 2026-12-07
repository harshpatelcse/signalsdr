from __future__ import annotations

import asyncio
import re
from typing import Any, Dict, List, Optional, Set

import dns.asyncresolver
import dns.exception

COMMON_DKIM_SELECTORS = [
    "default",
    "google",
    "selector1",
    "selector2",
    "zoho",
    "k1",
    "dkim",
    "mail",
    "s1",
    "s2",
    "smtp",
    "brevo",
    "resend",
]


async def _query_txt(name: str, resolver: dns.asyncresolver.Resolver) -> List[str]:
    try:
        answers = await resolver.resolve(name, "TXT", lifetime=5.0)
        records: List[str] = []
        for rdata in answers:
            chunks = [
                b.decode("utf-8", errors="ignore") if isinstance(b, bytes) else str(b)
                for b in getattr(rdata, "strings", [])
            ]
            records.append("".join(chunks) if chunks else str(rdata).strip('"'))
        return records
    except (dns.exception.DNSException, Exception):
        return []


async def _query_a_exists(name: str, resolver: dns.asyncresolver.Resolver) -> bool:
    """Checks Spamhaus DBL specifically for true 127.0.1.x listing codes (ignoring 127.255.255.x open-resolver notices)."""
    try:
        ans = await resolver.resolve(name, "A", lifetime=2.5)
        for rdata in ans:
            ip = str(rdata).strip()
            if ip.startswith("127.0.1."):
                return True
        return False
    except Exception:
        return False


async def _count_spf_lookups(domain: str, resolver: dns.asyncresolver.Resolver, depth: int = 0, seen: Optional[Set[str]] = None) -> int:
    if depth > 3:
        return 0
    visited = seen if seen is not None else set()
    if domain in visited:
        return 0
    visited.add(domain)

    txts = await _query_txt(domain, resolver)
    spf_recs = [r for r in txts if r.lower().startswith("v=spf1")]
    if not spf_recs:
        return 0

    tokens = spf_recs[0].split()
    total = 0
    sub_domains: List[str] = []
    for tok in tokens[1:]:
        clean = tok.lstrip("+-~?")
        low = clean.lower()
        if low.startswith("include:"):
            total += 1
            sub_domains.append(clean.split(":", 1)[1].strip())
        elif low.startswith("redirect="):
            total += 1
            sub_domains.append(clean.split("=", 1)[1].strip())
        elif low == "a" or low.startswith("a:") or low == "mx" or low.startswith("mx:") or low.startswith("ptr") or low.startswith("exists:"):
            total += 1

    if sub_domains:
        nested = await asyncio.gather(*[_count_spf_lookups(sd, resolver, depth + 1, visited) for sd in sub_domains[:6]])
        total += sum(nested)
    return total


def build_recommended_dns_records(domain: str) -> Dict[str, Dict[str, str]]:
    clean = domain.strip().lower().lstrip("@")
    return {
        "spf": {
            "type": "TXT",
            "host": "@",
            "value": "v=spf1 include:_spf.google.com include:spf.brevo.com ~all",
            "note": "Merge all sending includes into ONE SPF record; keep total DNS lookups <= 10.",
        },
        "dmarc": {
            "type": "TXT",
            "host": f"_dmarc.{clean}",
            "value": f"v=DMARC1; p=quarantine; pct=100; adkim=r; aspf=r; rua=mailto:dmarc@{clean}",
            "note": "Required by Google/Yahoo bulk guidelines; upgrade p=none -> p=quarantine or p=reject.",
        },
        "mta_sts_txt": {
            "type": "TXT",
            "host": f"_mta-sts.{clean}",
            "value": "v=STSv1; id=2026120801",
            "note": "Enforces TLS encryption on inbound/outbound SMTP connections.",
        },
        "tls_rpt": {
            "type": "TXT",
            "host": f"_smtp._tls.{clean}",
            "value": f"v=TLSRPTv1; rua=mailto:tlsrpt@{clean}",
            "note": "Receives daily TLS handshake diagnostic reports.",
        },
    }


async def check_domain_dns_health(
    domain: str,
    dkim_selector: Optional[str] = None,
) -> Dict[str, Any]:
    clean_domain = re.sub(r"^https?://", "", domain.strip().lower()).split("/")[0].lstrip("www.").lstrip("@")
    resolver = dns.asyncresolver.Resolver()
    resolver.timeout = 4.0
    resolver.lifetime = 5.0

    selectors_to_try: List[str] = []
    if dkim_selector:
        selectors_to_try.append(dkim_selector.strip())
    for s in COMMON_DKIM_SELECTORS:
        if s not in selectors_to_try:
            selectors_to_try.append(s)

    spf_task = _query_txt(clean_domain, resolver)
    dmarc_task = _query_txt(f"_dmarc.{clean_domain}", resolver)
    mta_sts_task = _query_txt(f"_mta-sts.{clean_domain}", resolver)
    tls_rpt_task = _query_txt(f"_smtp._tls.{clean_domain}", resolver)
    bimi_task = _query_txt(f"default._bimi.{clean_domain}", resolver)
    dkim_tasks = [_query_txt(f"{sel}._domainkey.{clean_domain}", resolver) for sel in selectors_to_try]
    dbl_spamhaus_task = _query_a_exists(f"{clean_domain}.dbl.spamhaus.org", resolver)

    results = await asyncio.gather(
        spf_task,
        dmarc_task,
        mta_sts_task,
        tls_rpt_task,
        bimi_task,
        dbl_spamhaus_task,
        *dkim_tasks,
    )
    root_txts = results[0]
    dmarc_txts = results[1]
    mta_sts_txts = results[2]
    tls_rpt_txts = results[3]
    bimi_txts = results[4]
    on_spamhaus_dbl = bool(results[5])
    dkim_results = results[6:]

    # 1. SPF Evaluation + RFC 7208 10-lookup check
    spf_records = [r for r in root_txts if r.lower().startswith("v=spf1")]
    spf_lookups = 0
    if spf_records:
        spf_lookups = await _count_spf_lookups(clean_domain, resolver)

    spf_status = "FAIL"
    spf_note = "Missing SPF TXT record on root/subdomain."
    if len(spf_records) > 1:
        spf_status = "WARNING"
        spf_note = "Multiple SPF records detected; merge into a single v=spf1 record."
    elif len(spf_records) == 1:
        rec = spf_records[0].lower()
        if spf_lookups > 10:
            spf_status = "FAIL"
            spf_note = f"SPF exceeds RFC 7208 limit ({spf_lookups}/10 DNS lookups) — triggers PermError."
        elif "-all" in rec or "~all" in rec:
            if spf_lookups >= 8:
                spf_status = "WARNING"
                spf_note = f"Valid SPF, but approaching lookup cap ({spf_lookups}/10 lookups)."
            else:
                spf_status = "PASS"
                spf_note = f"Valid SPF record configured ({spf_lookups}/10 DNS lookups)."
        else:
            spf_status = "WARNING"
            spf_note = "SPF found, but lacks strict '-all' or '~all' qualifier."

    # 2. DKIM Evaluation
    matched_dkim_selector: Optional[str] = None
    matched_dkim_record: Optional[str] = None
    for sel, recs in zip(selectors_to_try, dkim_results):
        for r in recs:
            if "v=dkim1" in r.lower() or "p=" in r.lower():
                matched_dkim_selector = sel
                matched_dkim_record = r
                break
        if matched_dkim_record:
            break

    if matched_dkim_record:
        dkim_status = "PASS"
        dkim_note = f"DKIM verified on selector '{matched_dkim_selector}'."
    else:
        dkim_status = "WARNING"
        dkim_note = (
            f"No DKIM TXT found on checked selectors ({', '.join(selectors_to_try[:5])}). "
            "Add your exact provider DKIM selector if custom."
        )

    # 3. DMARC Evaluation
    dmarc_records = [r for r in dmarc_txts if r.lower().startswith("v=dmarc1")]
    dmarc_status = "FAIL"
    dmarc_note = f"Missing _dmarc.{clean_domain} TXT record."
    if dmarc_records:
        rec = dmarc_records[0].lower()
        if "p=reject" in rec or "p=quarantine" in rec:
            dmarc_status = "PASS"
            dmarc_note = "Enforced DMARC policy active."
        else:
            dmarc_status = "WARNING"
            dmarc_note = "DMARC present with p=none (monitoring only). Recommend p=quarantine."

    # 4. Advanced DNS Shield (MTA-STS, TLS-RPT, BIMI, DNSBL)
    mta_sts_present = any("v=stsv1" in r.lower() for r in mta_sts_txts)
    tls_rpt_present = any("v=tlsrptv1" in r.lower() for r in tls_rpt_txts)
    bimi_present = any("v=bimi1" in r.lower() for r in bimi_txts)

    overall = "PASS"
    if "FAIL" in (spf_status, dmarc_status) or on_spamhaus_dbl:
        overall = "FAIL"
    elif "WARNING" in (spf_status, dkim_status, dmarc_status):
        overall = "WARNING"

    dns_score = 0
    dns_score += 30 if spf_status == "PASS" else (15 if spf_status == "WARNING" else 0)
    dns_score += 25 if dkim_status == "PASS" else (10 if dkim_status == "WARNING" else 0)
    dns_score += 25 if dmarc_status == "PASS" else (12 if dmarc_status == "WARNING" else 0)
    dns_score += 7 if mta_sts_present else 0
    dns_score += 5 if tls_rpt_present else 0
    dns_score += 4 if bimi_present else 0
    dns_score += 4 if not on_spamhaus_dbl else 0
    if on_spamhaus_dbl:
        dns_score = max(0, dns_score - 40)

    return {
        "domain": clean_domain,
        "spf": spf_status,
        "dkim": dkim_status,
        "dmarc": dmarc_status,
        "overall": overall,
        "dns_score": dns_score,
        "details": {
            "spf": {
                "record": spf_records[0] if spf_records else None,
                "lookups": spf_lookups,
                "note": spf_note,
            },
            "dkim": {
                "selector": matched_dkim_selector,
                "record": matched_dkim_record[:180] + "..." if matched_dkim_record and len(matched_dkim_record) > 180 else matched_dkim_record,
                "note": dkim_note,
            },
            "dmarc": {"record": dmarc_records[0] if dmarc_records else None, "note": dmarc_note},
        },
        "advanced": {
            "mta_sts": {"status": "PASS" if mta_sts_present else "MISSING", "record": mta_sts_txts[0] if mta_sts_txts else None},
            "tls_rpt": {"status": "PASS" if tls_rpt_present else "MISSING", "record": tls_rpt_txts[0] if tls_rpt_txts else None},
            "bimi": {"status": "PASS" if bimi_present else "MISSING", "record": bimi_txts[0] if bimi_txts else None},
            "dnsbl": {"listed": on_spamhaus_dbl, "status": "FAIL" if on_spamhaus_dbl else "CLEAN", "checked": ["dbl.spamhaus.org"]},
        },
        "recommended_records": build_recommended_dns_records(clean_domain),
    }
