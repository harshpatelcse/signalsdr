from __future__ import annotations

import asyncio
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

HIGH_INTENT_ROLE_KEYWORDS = (
    "sdr", "bdr", "sales", "account executive", "revops", "revenue", "growth",
    "marketing", "security", "soc2", "compliance", "ciso", "devops", "platform",
    "ai", "machine learning", "data", "product", "vp", "head of", "founding",
)


def _slug_candidates(domain: str, company_name: str = "") -> List[str]:
    stem = domain.strip().lower().lstrip("www.").split(".")[0]
    name_slug = re.sub(r"[^a-z0-9]+", "", company_name.lower()) if company_name else ""
    hyphen_slug = re.sub(r"[^a-z0-9]+", "-", company_name.lower()).strip("-") if company_name else ""
    out: List[str] = []
    for s in (stem, name_slug, hyphen_slug):
        if s and len(s) >= 2 and s not in out:
            out.append(s)
    return out[:3]


async def probe_ats_jobs(
    domain: str,
    company_name: str = "",
    client: Optional[httpx.AsyncClient] = None,
) -> Dict[str, Any]:
    """
    Probes zero-key public ATS endpoints (Greenhouse, Ashby, Lever) to surface live
    hiring signals and exact open job titles.
    """
    slugs = _slug_candidates(domain, company_name)
    if not slugs:
        return {"ats_provider": None, "total_jobs": 0, "notable_roles": [], "source_url": ""}

    async def _fetch(u: str) -> Optional[httpx.Response]:
        try:
            if client is not None:
                return await client.get(u)
            async with httpx.AsyncClient(timeout=3.0) as c:
                return await c.get(u)
        except Exception:
            return None

    async def _probe_greenhouse(slug: str) -> Optional[Dict[str, Any]]:
        resp = await _fetch(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=false")
        if resp and resp.status_code == 200:
            jobs = resp.json().get("jobs") or []
            if jobs:
                titles = [str(j.get("title") or "").strip() for j in jobs if j.get("title")]
                notable = [t for t in titles if any(k in t.lower() for k in HIGH_INTENT_ROLE_KEYWORDS)][:5] or titles[:5]
                return {
                    "ats_provider": "Greenhouse",
                    "total_jobs": len(jobs),
                    "notable_roles": notable,
                    "source_url": f"https://boards.greenhouse.io/{slug}",
                }
        return None

    async def _probe_ashby(slug: str) -> Optional[Dict[str, Any]]:
        resp = await _fetch(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")
        if resp and resp.status_code == 200:
            jobs = resp.json().get("jobs") or []
            if jobs:
                titles = [str(j.get("title") or "").strip() for j in jobs if j.get("title")]
                notable = [t for t in titles if any(k in t.lower() for k in HIGH_INTENT_ROLE_KEYWORDS)][:5] or titles[:5]
                return {
                    "ats_provider": "Ashby",
                    "total_jobs": len(jobs),
                    "notable_roles": notable,
                    "source_url": f"https://jobs.ashbyhq.com/{slug}",
                }
        return None

    async def _probe_lever(slug: str) -> Optional[Dict[str, Any]]:
        resp = await _fetch(f"https://api.lever.co/v0/postings/{slug}?mode=json")
        if resp and resp.status_code == 200:
            jobs = resp.json() if isinstance(resp.json(), list) else []
            if jobs:
                titles = [str(j.get("text") or "").strip() for j in jobs if j.get("text")]
                notable = [t for t in titles if any(k in t.lower() for k in HIGH_INTENT_ROLE_KEYWORDS)][:5] or titles[:5]
                return {
                    "ats_provider": "Lever",
                    "total_jobs": len(jobs),
                    "notable_roles": notable,
                    "source_url": f"https://jobs.lever.co/{slug}",
                }
        return None

    for slug in slugs[:2]:
        results = await asyncio.gather(_probe_greenhouse(slug), _probe_ashby(slug), _probe_lever(slug))
        for hit in results:
            if hit:
                return hit

    return {"ats_provider": None, "total_jobs": 0, "notable_roles": [], "source_url": ""}


async def probe_rdap_domain(domain: str, client: Optional[httpx.AsyncClient] = None) -> Dict[str, Any]:
    """Queries public RDAP JSON for domain registration date, age, and registrar."""
    url = f"https://rdap.org/domain/{domain.strip().lower()}"
    try:
        if client is not None:
            resp = await client.get(url)
        else:
            async with httpx.AsyncClient(timeout=4.5, follow_redirects=True) as c:
                resp = await c.get(url)
        if resp.status_code != 200:
            return {}
        data = resp.json()
        registered_at = ""
        for ev in data.get("events") or []:
            if ev.get("eventAction") == "registration" and ev.get("eventDate"):
                registered_at = str(ev["eventDate"])
                break
        age_years = None
        if registered_at:
            try:
                dt = datetime.fromisoformat(registered_at.replace("Z", "+00:00"))
                age_years = round((datetime.now(timezone.utc) - dt).days / 365.25, 1)
            except Exception:
                pass
        return {
            "registered_at": registered_at[:10] if registered_at else "",
            "age_years": age_years,
            "is_young_domain": bool(age_years is not None and age_years < 2.0),
            "source_url": url,
        }
    except Exception:
        return {}


async def probe_crtsh_subdomains(domain: str, client: Optional[httpx.AsyncClient] = None) -> Dict[str, Any]:
    """Queries crt.sh Certificate Transparency logs for product/API subdomains."""
    url = f"https://crt.sh/?q={quote_plus('%.' + domain)}&output=json"
    interesting_prefixes = ("api.", "app.", "docs.", "status.", "portal.", "ai.", "cloud.", "dashboard.", "pay.")
    try:
        if client is not None:
            resp = await client.get(url)
        else:
            async with httpx.AsyncClient(timeout=5.0) as c:
                resp = await c.get(url)
        if resp.status_code != 200:
            return {}
        rows = resp.json()
        if not isinstance(rows, list):
            return {}
        found: List[str] = []
        seen = set()
        for r in rows[:150]:
            nv = str(r.get("name_value") or "").lower()
            for host in nv.splitlines():
                host = host.strip().lstrip("*.")
                if host and host not in seen and any(host.startswith(p) for p in interesting_prefixes):
                    seen.add(host)
                    found.append(host)
                    if len(found) >= 6:
                        break
            if len(found) >= 6:
                break
        return {"subdomains": found, "source_url": f"https://crt.sh/?q={domain}"} if found else {}
    except Exception:
        return {}


async def probe_gleif_entity(company_name: str, client: Optional[httpx.AsyncClient] = None) -> Dict[str, Any]:
    """Queries global GLEIF LEI registry for verified corporate entity & HQ jurisdiction."""
    clean = (company_name or "").strip()
    if len(clean) < 2:
        return {}
    url = f"https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]={quote_plus(clean)}&page[size]=1"
    try:
        if client is not None:
            resp = await client.get(url)
        else:
            async with httpx.AsyncClient(timeout=4.5) as c:
                resp = await c.get(url)
        if resp.status_code != 200:
            return {}
        items = resp.json().get("data") or []
        if not items:
            return {}
        attrs = (items[0].get("attributes") or {}).get("entity") or {}
        hq = attrs.get("headquartersAddress") or {}
        return {
            "legal_name": (attrs.get("legalName") or {}).get("name") or clean,
            "country": hq.get("country") or "",
            "city": hq.get("city") or "",
            "lei": items[0].get("id") or "",
            "source_url": url,
        }
    except Exception:
        return {}


async def audit_aeo_and_site_health(domain: str, html: str = "") -> Dict[str, Any]:
    """
    Evaluates Answer Engine Optimization (AEO) & website outreach hooks:
    - llms.txt presence (ChatGPT/Perplexity readiness)
    - Schema.org JSON-LD structured data
    - Meta description & H1 clarity
    - Pricing / Security / Careers pages discoverability
    """
    base = f"https://{domain.strip().lower().lstrip('www.')}"
    llms_present = False
    robots_blocks_ai = False

    async with httpx.AsyncClient(timeout=4.5, follow_redirects=True) as client:
        if not html:
            try:
                r = await client.get(base, headers={"User-Agent": "SignalSDR/2.0"})
                if r.status_code < 400:
                    html = r.text[:160_000]
            except Exception:
                html = ""

        async def _check_llms() -> bool:
            try:
                r = await client.get(f"{base}/llms.txt")
                return r.status_code == 200 and len(r.text.strip()) > 30
            except Exception:
                return False

        async def _check_robots() -> bool:
            try:
                r = await client.get(f"{base}/robots.txt")
                if r.status_code == 200:
                    low = r.text.lower()
                    return "gptbot" in low and "disallow: /" in low
            except Exception:
                pass
            return False

        llms_present, robots_blocks_ai = await asyncio.gather(_check_llms(), _check_robots())

    has_schema = 'application/ld+json' in html.lower() if html else False
    has_og = 'property="og:title"' in html.lower() or "property='og:title'" in html.lower() if html else False
    soup = BeautifulSoup(html, "html.parser") if html else None
    has_meta_desc = bool(soup and soup.find("meta", attrs={"name": re.compile("^description$", re.I)}))
    has_h1 = bool(soup and soup.find("h1"))

    score = 20
    if html:
        score += 20
    if has_h1:
        score += 15
    if has_meta_desc:
        score += 15
    if has_schema:
        score += 15
    if has_og:
        score += 5
    if llms_present:
        score += 10
    if robots_blocks_ai:
        score -= 10
    score = max(0, min(100, score))

    grade = "A+" if score >= 90 else ("A" if score >= 80 else ("B" if score >= 65 else ("C" if score >= 50 else "D")))
    missing: List[str] = []
    if not llms_present:
        missing.append("missing /llms.txt for AI search engines")
    if not has_schema:
        missing.append("no JSON-LD Schema.org metadata")
    if not has_meta_desc:
        missing.append("missing meta description")
    if robots_blocks_ai:
        missing.append("robots.txt blocks GPTBot")

    hook = (
        f"AEO audit graded {domain} {grade} ({score}/100)"
        + (f" — noticed {missing[0]}" if missing else " — strong AI-search readiness")
    )
    return {
        "aeo_score": score,
        "aeo_grade": grade,
        "llms_txt": llms_present,
        "schema_json_ld": has_schema,
        "meta_description": has_meta_desc,
        "open_graph": has_og,
        "blocks_ai_crawlers": robots_blocks_ai,
        "missing": missing,
        "outreach_hook": hook,
    }


def compute_icp_fit_score(
    icp_blueprint: Dict[str, Any],
    company_meta: Dict[str, Any],
    signals: Dict[str, Any],
    verification_confidence: int = 70,
) -> int:
    """Deterministic 0-100 ICP Fit Score combining keyword overlap, live signals & verification."""
    score = 35
    blob = " ".join(
        [
            str(company_meta.get("company_name") or ""),
            str(company_meta.get("match_reason") or ""),
            str(company_meta.get("company_summary") or ""),
            " ".join(signals.get("tech_stack") or []),
            " ".join((signals.get("ats") or {}).get("notable_roles") or []),
        ]
    ).lower()

    kws = (icp_blueprint.get("search_keywords") or []) + (icp_blueprint.get("target_industries") or [])
    kw_hits = sum(1 for k in kws if str(k).strip().lower() in blob)
    score += min(25, kw_hits * 8)

    ats = signals.get("ats") or {}
    if int(ats.get("total_jobs") or 0) > 0:
        score += 15
    if signals.get("tech_stack"):
        score += min(10, len(signals["tech_stack"]) * 3)
    if (signals.get("rdap") or {}).get("registered_at"):
        score += 5
    if verification_confidence >= 85:
        score += 10
    elif verification_confidence < 50:
        score -= 10
    return max(0, min(100, score))


async def run_company_signal_radar(
    domain: str,
    company_name: str = "",
    html: str = "",
    include_aeo: bool = True,
) -> Dict[str, Any]:
    """
    Runs zero-key buying signal probes in parallel and builds a strictly-cited
    Evidence Ledger so AI copywriting never hallucinates company facts.
    """
    clean_dom = re.sub(r"^https?://", "", (domain or "").strip().lower()).split("/")[0].lstrip("www.")
    if not clean_dom or "." not in clean_dom:
        return {"domain": clean_dom, "evidence_ledger": [], "signals_summary": ""}

    now_iso = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=3.5, follow_redirects=True) as client:
        ats_task = probe_ats_jobs(clean_dom, company_name, client=client)
        rdap_task = probe_rdap_domain(clean_dom, client=client)
        crt_task = probe_crtsh_subdomains(clean_dom, client=client)
        gleif_task = probe_gleif_entity(company_name or clean_dom.split(".")[0], client=client)
        aeo_task = audit_aeo_and_site_health(clean_dom, html=html) if include_aeo else asyncio.sleep(0, result={})

        try:
            ats, rdap, crt, gleif, aeo = await asyncio.wait_for(
                asyncio.gather(ats_task, rdap_task, crt_task, gleif_task, aeo_task),
                timeout=4.5,
            )
        except Exception:
            ats, rdap, crt, gleif, aeo = (
                {"ats_provider": None, "total_jobs": 0, "notable_roles": [], "source_url": ""},
                {},
                {},
                {},
                {},
            )

    evidence: List[Dict[str, Any]] = []
    summary_parts: List[str] = []

    if ats.get("total_jobs"):
        roles_str = ", ".join(ats["notable_roles"][:3])
        claim = f"Actively hiring {ats['total_jobs']} open roles on {ats['ats_provider']} (incl. {roles_str})"
        summary_parts.append(claim)
        evidence.append({
            "category": "hiring",
            "claim": claim,
            "source_url": ats["source_url"],
            "confidence": "HIGH",
            "observed_at": now_iso,
        })

    if rdap.get("registered_at"):
        age_txt = f"{rdap['age_years']} yrs old" if rdap.get("age_years") is not None else "active"
        claim = f"Domain registered {rdap['registered_at']} ({age_txt})"
        if rdap.get("is_young_domain"):
            summary_parts.append(f"Young/growing domain ({age_txt})")
        evidence.append({
            "category": "domain_rdap",
            "claim": claim,
            "source_url": rdap["source_url"],
            "confidence": "HIGH",
            "observed_at": now_iso,
        })

    if crt.get("subdomains"):
        subs = ", ".join(crt["subdomains"][:4])
        claim = f"Active product/API subdomains detected: {subs}"
        summary_parts.append(claim)
        evidence.append({
            "category": "infrastructure",
            "claim": claim,
            "source_url": crt["source_url"],
            "confidence": "MEDIUM",
            "observed_at": now_iso,
        })

    if gleif.get("legal_name"):
        loc = f"{gleif.get('city', '')}, {gleif.get('country', '')}".strip(", ")
        claim = f"Verified legal entity: {gleif['legal_name']}" + (f" ({loc})" if loc else "")
        evidence.append({
            "category": "registry",
            "claim": claim,
            "source_url": gleif["source_url"],
            "confidence": "HIGH",
            "observed_at": now_iso,
        })

    if isinstance(aeo, dict) and aeo.get("outreach_hook"):
        summary_parts.append(aeo["outreach_hook"])
        evidence.append({
            "category": "aeo_audit",
            "claim": aeo["outreach_hook"],
            "source_url": f"https://{clean_dom}",
            "confidence": "HIGH",
            "observed_at": now_iso,
        })

    return {
        "domain": clean_dom,
        "ats": ats,
        "rdap": rdap,
        "crt": crt,
        "gleif": gleif,
        "aeo": aeo if isinstance(aeo, dict) else {},
        "hiring_signal": summary_parts[0] if ats.get("total_jobs") else "",
        "aeo_finding": aeo.get("outreach_hook", "") if isinstance(aeo, dict) else "",
        "signals_summary": "; ".join(summary_parts),
        "evidence_ledger": evidence,
    }
