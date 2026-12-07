from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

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
]


async def _query_txt(name: str, resolver: dns.asyncresolver.Resolver) -> List[str]:
    try:
        answers = await resolver.resolve(name, "TXT", lifetime=5.0)
        records: List[str] = []
        for rdata in answers:
            # TXT strings may be split across chunks; join cleanly
            chunks = [
                b.decode("utf-8", errors="ignore") if isinstance(b, bytes) else str(b)
                for b in getattr(rdata, "strings", [])
            ]
            records.append("".join(chunks) if chunks else str(rdata).strip('"'))
        return records
    except (dns.exception.DNSException, Exception):
        return []


async def check_domain_dns_health(
    domain: str,
    dkim_selector: Optional[str] = None,
) -> Dict[str, Any]:
    clean_domain = domain.strip().lower().lstrip("@")
    resolver = dns.asyncresolver.Resolver()
    resolver.timeout = 4.0
    resolver.lifetime = 5.0

    # Run SPF, DMARC, and DKIM probes concurrently
    selectors_to_try: List[str] = []
    if dkim_selector:
        selectors_to_try.append(dkim_selector.strip())
    for s in COMMON_DKIM_SELECTORS:
        if s not in selectors_to_try:
            selectors_to_try.append(s)

    spf_task = _query_txt(clean_domain, resolver)
    dmarc_task = _query_txt(f"_dmarc.{clean_domain}", resolver)
    dkim_tasks = [_query_txt(f"{sel}._domainkey.{clean_domain}", resolver) for sel in selectors_to_try]

    results = await asyncio.gather(spf_task, dmarc_task, *dkim_tasks)
    root_txts = results[0]
    dmarc_txts = results[1]
    dkim_results = results[2:]

    # 1. SPF Evaluation
    spf_records = [r for r in root_txts if r.lower().startswith("v=spf1")]
    spf_status = "FAIL"
    spf_note = "Missing SPF TXT record on root/subdomain."
    if len(spf_records) > 1:
        spf_status = "WARNING"
        spf_note = "Multiple SPF records detected; merge into a single v=spf1 record."
    elif len(spf_records) == 1:
        rec = spf_records[0].lower()
        if "-all" in rec or "~all" in rec:
            spf_status = "PASS"
            spf_note = "Valid SPF record configured."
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

    overall = "PASS"
    if "FAIL" in (spf_status, dmarc_status):
        overall = "FAIL"
    elif "WARNING" in (spf_status, dkim_status, dmarc_status):
        overall = "WARNING"

    return {
        "domain": clean_domain,
        "spf": spf_status,
        "dkim": dkim_status,
        "dmarc": dmarc_status,
        "overall": overall,
        "details": {
            "spf": {"record": spf_records[0] if spf_records else None, "note": spf_note},
            "dkim": {
                "selector": matched_dkim_selector,
                "record": matched_dkim_record[:180] + "..." if matched_dkim_record and len(matched_dkim_record) > 180 else matched_dkim_record,
                "note": dkim_note,
            },
            "dmarc": {"record": dmarc_records[0] if dmarc_records else None, "note": dmarc_note},
        },
    }
