from __future__ import annotations

import asyncio
import csv
import io
import json
import re
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import quote_plus, urlparse

import httpx
from bs4 import BeautifulSoup

from app.core.config import get_settings
from app.services.llm_router import complete_json
from app.services.scraper import micro_enrich_company_website
from app.services.verifier import lookup_mx_hosts


def parse_csv_leads(csv_bytes: bytes, column_mapping: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    """
    Parses uploaded CSV bytes with automatic header detection or explicit column mapping.
    Returns normalized lead dicts and detected header info.
    """
    text = csv_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = list(reader.fieldnames or [])
    if not headers:
        raise ValueError("CSV file has no header row.")

    def _guess_col(candidates: Tuple[str, ...]) -> Optional[str]:
        for h in headers:
            norm = re.sub(r"[^a-z0-9]", "", h.lower())
            if norm in candidates:
                return h
        for h in headers:
            norm = re.sub(r"[^a-z0-9]", "", h.lower())
            if any(c in norm for c in candidates):
                return h
        return None

    auto_map = {
        "email": _guess_col(("email", "emailaddress", "workemail", "businessemail", "mail")),
        "first_name": _guess_col(("firstname", "first", "fname", "givenname")),
        "last_name": _guess_col(("lastname", "last", "lname", "surname", "familyname")),
        "job_title": _guess_col(("jobtitle", "title", "role", "position", "designation")),
        "company_name": _guess_col(("companyname", "company", "organization", "org", "account")),
        "company_website": _guess_col(("companywebsite", "website", "url", "domain", "companysite")),
    }
    if column_mapping:
        for k, v in column_mapping.items():
            if v and v in headers:
                auto_map[k] = v

    if not auto_map.get("email"):
        raise ValueError(f"Could not detect an email column in CSV headers: {headers}")

    leads: List[Dict[str, Any]] = []
    seen_emails: Set[str] = set()
    for row in reader:
        raw_email = (row.get(auto_map["email"] or "") or "").strip().lower()
        if not raw_email or raw_email in seen_emails:
            continue
        seen_emails.add(raw_email)

        website = (row.get(auto_map["company_website"] or "") or "").strip() if auto_map["company_website"] else ""
        if not website and "@" in raw_email:
            domain = raw_email.split("@", 1)[1]
            if domain not in ("gmail.com", "yahoo.com", "outlook.com", "hotmail.com"):
                website = f"https://{domain}"

        leads.append(
            {
                "email": raw_email,
                "first_name": (row.get(auto_map["first_name"] or "") or "").strip() if auto_map["first_name"] else "",
                "last_name": (row.get(auto_map["last_name"] or "") or "").strip() if auto_map["last_name"] else "",
                "job_title": (row.get(auto_map["job_title"] or "") or "").strip() if auto_map["job_title"] else "",
                "company_name": (row.get(auto_map["company_name"] or "") or "").strip() if auto_map["company_name"] else "",
                "company_website": website,
            }
        )

    return {
        "headers": headers,
        "column_mapping": auto_map,
        "leads": leads,
    }


def translate_icp_to_queries(icp_blueprint: Dict[str, Any]) -> Dict[str, Any]:
    titles = icp_blueprint.get("buyer_personas") or ["Founder", "Head of Growth"]
    industries = icp_blueprint.get("target_industries") or ["B2B SaaS"]
    geographies = icp_blueprint.get("geographies") or ["United States"]
    keywords = icp_blueprint.get("search_keywords") or industries
    size = icp_blueprint.get("company_size") or {}
    min_emp = int(size.get("min_employees") or 10)
    max_emp = int(size.get("max_employees") or 250)

    web_queries = [
        f'"{ind}" "{title}" "{geo}" contact email'
        for ind in industries[:2]
        for title in titles[:2]
        for geo in geographies[:1]
    ]
    return {
        "titles": titles,
        "industries": industries,
        "geographies": geographies,
        "keywords": keywords,
        "headcount_range": f"{min_emp},{max_emp}",
        "web_queries": web_queries[:4],
    }


async def _fetch_apollo_leads(api_key: str, query_spec: Dict[str, Any], limit: int) -> List[Dict[str, Any]]:
    if not api_key:
        return []
    url = "https://api.apollo.io/v1/mixed_people/search"
    headers = {"Content-Type": "application/json", "Cache-Control": "no-cache", "X-Api-Key": api_key}
    payload = {
        "person_titles": query_spec["titles"][:5],
        "person_locations": query_spec["geographies"][:3],
        "organization_num_employees_ranges": [query_spec["headcount_range"]],
        "q_keywords": " ".join(query_spec["keywords"][:4]),
        "page": 1,
        "per_page": min(limit, 25),
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code != 200:
                return []
            people = resp.json().get("people") or []
            out: List[Dict[str, Any]] = []
            for p in people:
                em = (p.get("email") or "").strip().lower()
                if not em or "email_not_unlocked" in em:
                    continue
                org = p.get("organization") or {}
                out.append(
                    {
                        "email": em,
                        "first_name": p.get("first_name") or "",
                        "last_name": p.get("last_name") or "",
                        "job_title": p.get("title") or "",
                        "company_name": org.get("name") or "",
                        "company_website": org.get("website_url") or "",
                        "source": "apollo",
                    }
                )
            return out
    except Exception:
        return []


async def _fetch_hunter_domain_leads(api_key: str, domain: str, limit: int = 10) -> List[Dict[str, Any]]:
    if not api_key or not domain:
        return []
    url = "https://api.hunter.io/v2/domain-search"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, params={"domain": domain, "api_key": api_key, "limit": min(limit, 10)})
            if resp.status_code != 200:
                return []
            data = resp.json().get("data") or {}
            org_name = data.get("organization") or domain
            out: List[Dict[str, Any]] = []
            for item in data.get("emails") or []:
                em = (item.get("value") or "").strip().lower()
                if not em:
                    continue
                out.append(
                    {
                        "email": em,
                        "first_name": item.get("first_name") or "",
                        "last_name": item.get("last_name") or "",
                        "job_title": item.get("position") or "",
                        "company_name": org_name,
                        "company_website": f"https://{domain}",
                        "source": "hunter",
                    }
                )
            return out
    except Exception:
        return []


async def _ai_discover_target_companies(
    icp_blueprint: Dict[str, Any],
    business_summary: Dict[str, Any],
    byok_keys: Optional[Dict[str, str]] = None,
    count: int = 10,
) -> List[Dict[str, Any]]:
    """
    Uses AI to identify real B2B target companies matching the exact problem & solution
    described in the locked ICP & business profile.
    """
    problem = icp_blueprint.get("primary_pain_point") or "Manual, inefficient B2B workflows"
    solution = icp_blueprint.get("value_proposition") or business_summary.get("product_summary") or ""
    industries = icp_blueprint.get("target_industries") or ["B2B SaaS"]
    geographies = icp_blueprint.get("geographies") or ["United States"]
    personas = icp_blueprint.get("buyer_personas") or ["Founder", "Head of Growth"]

    system = "You are a B2B lead researcher. Identify real companies with valid public websites that fit the buyer problem and solution."
    user = f"""
Based on this problem and solution, list {min(count, 12)} real B2B companies that match the Ideal Customer Profile.
Only include real, well-known or verifiable companies with accurate primary domain names (no fake or made-up domains).

PROBLEM WE SOLVE: {problem}
OUR SOLUTION: {solution}
TARGET INDUSTRIES: {json.dumps(industries)}
TARGET GEOGRAPHIES: {json.dumps(geographies)}
BUYER PERSONAS: {json.dumps(personas)}

Output JSON:
{{
  "companies": [
    {{
      "company_name": "string",
      "domain": "example.com",
      "target_job_title": "VP of Sales",
      "match_reason": "1-sentence explanation of why they have this problem and fit our solution"
    }}
  ]
}}
"""
    try:
        res = await complete_json(system, user, byok_keys=byok_keys, temperature=0.3, max_tokens=2500)
        companies = res["data"].get("companies") or []
        cleaned: List[Dict[str, Any]] = []
        blocked_tlds = (".example", ".test", ".localhost", ".invalid")
        blocked_domains = {"example.com", "example.org", "example.net", "yourdomain.com", "domain.com", "company.com", "email.com"}
        for c in companies:
            dom = str(c.get("domain") or "").strip().lower()
            dom = re.sub(r"^https?://", "", dom).split("/")[0].lstrip("www.")
            if not dom or "." not in dom or dom in blocked_domains or dom.endswith(blocked_tlds):
                continue
            cleaned.append(
                {
                    "company_name": str(c.get("company_name") or dom.split(".")[0].capitalize()).strip(),
                    "domain": dom,
                    "target_job_title": str(c.get("target_job_title") or personas[0]).strip(),
                    "match_reason": str(c.get("match_reason") or "").strip(),
                }
            )
        return cleaned
    except Exception:
        return []


async def _scrape_domain_contacts(
    dom: str,
    company_meta: Dict[str, Any],
    default_title: str,
    hunter_key: str = "",
    client: Optional[httpx.AsyncClient] = None,
) -> List[Dict[str, Any]]:
    """
    Verifies a domain has live DNS MX records, crawls public homepage/contact pages
    for real published email addresses matching the company domain, and falls back to Hunter or role contact if MX-verified.
    """
    mx_hosts = await lookup_mx_hosts(dom)
    if not mx_hosts:
        return []

    found_leads: List[Dict[str, Any]] = []
    seen_emails: Set[str] = set()
    match_reason = company_meta.get("match_reason") or ""
    company_name = company_meta.get("company_name") or dom.split(".")[0].capitalize()
    job_title = company_meta.get("target_job_title") or default_title

    if hunter_key:
        h_leads = await _fetch_hunter_domain_leads(hunter_key, dom, limit=4)
        for hl in h_leads:
            em = hl["email"]
            if em not in seen_emails:
                seen_emails.add(em)
                hl["match_reason"] = match_reason
                found_leads.append(hl)

    if not found_leads:
        email_re = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
        ignored_prefixes = ("noreply@", "no-reply@", "donotreply@", "privacy@", "abuse@", "postmaster@", "sentry@", "mailer-daemon@")
        placeholder_locals = {"name", "user", "you", "yourname", "email", "test", "sample", "demo", "john.doe", "jane.doe", "first.last"}
        placeholder_domains = {"example.com", "example.org", "example.net", "yourdomain.com", "domain.com", "company.com", "email.com", "sentry.io", "wixpress.com"}
        blocked_tlds = (".example", ".test", ".localhost", ".invalid", ".local")
        root_dom = ".".join(dom.split(".")[-2:])

        async def _get(u: str) -> Optional[httpx.Response]:
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"}
            if client is not None:
                return await client.get(u, headers=headers)
            async with httpx.AsyncClient(timeout=5.0, follow_redirects=True) as local_client:
                return await local_client.get(u, headers=headers)

        for path in ("", "/contact"):
            url = f"https://{dom}{path}"
            try:
                resp = await _get(url)
                if not resp or resp.status_code >= 400:
                    continue
                for em in email_re.findall(resp.text[:150_000]):
                    em_l = em.lower()
                    if em_l.endswith((".png", ".jpg", ".jpeg", ".svg", ".webp", ".css", ".js", ".woff2", ".gif")):
                        continue
                    if em_l.startswith(ignored_prefixes) or "@" not in em_l:
                        continue
                    local, em_dom = em_l.split("@", 1)
                    if local in placeholder_locals or em_dom in placeholder_domains or em_dom.endswith(blocked_tlds):
                        continue
                    # Only accept addresses belonging to this company's domain (prevents docs snippets)
                    if em_dom != dom and not em_dom.endswith("." + root_dom) and em_dom != root_dom:
                        continue
                    if em_l in seen_emails:
                        continue
                    seen_emails.add(em_l)
                    first = local.split(".")[0].capitalize() if "." in local else ""
                    found_leads.append(
                        {
                            "email": em_l,
                            "first_name": first,
                            "last_name": "",
                            "job_title": job_title,
                            "company_name": company_name,
                            "company_website": f"https://{dom}",
                            "match_reason": match_reason,
                            "source": "ai_problem_match+web_scrape",
                        }
                    )
                    if len(found_leads) >= 2:
                        break
            except Exception:
                continue
            if found_leads:
                break

    # If domain has valid MX + live website (AI-matched or explicit seed domain) but hides email in static HTML, surface role contact for SMTP verify
    if not found_leads and (company_meta.get("from_ai") or company_meta.get("from_seed")):
        found_leads.append(
            {
                "email": f"hello@{dom}",
                "first_name": "",
                "last_name": "",
                "job_title": job_title,
                "company_name": company_name,
                "company_website": f"https://{dom}",
                "match_reason": match_reason,
                "source": "ai_problem_match",
            }
        )

    return found_leads


async def _open_source_web_discovery(
    query_spec: Dict[str, Any],
    seed_domains: List[str],
    ai_companies: List[Dict[str, Any]],
    hunter_key: str = "",
    max_results: int = 20,
) -> List[Dict[str, Any]]:
    domain_meta: Dict[str, Dict[str, Any]] = {}

    for d in seed_domains:
        clean = d.strip().lower().lstrip("www.")
        if clean:
            domain_meta[clean] = {
                "company_name": clean.split(".")[0].capitalize(),
                "from_ai": False,
                "from_seed": True,
                "match_reason": f"Target company domain ({clean}) selected for outreach.",
            }

    for c in ai_companies:
        dom = c["domain"]
        domain_meta[dom] = {**c, "from_ai": True}

    if len(domain_meta) < 5:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        }
        for q in query_spec["web_queries"][:2]:
            try:
                async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
                    resp = await client.get(f"https://html.duckduckgo.com/html/?q={quote_plus(q)}", headers=headers)
                    if resp.status_code == 200:
                        soup = BeautifulSoup(resp.text, "html.parser")
                        for a in soup.select("a.result__url, a.result__a"):
                            href = a.get("href") or ""
                            if href.startswith("http"):
                                netloc = urlparse(href).netloc.lower().lstrip("www.")
                                if netloc and not any(
                                    bad in netloc
                                    for bad in ("linkedin.com", "facebook.com", "twitter.com", "x.com", "wikipedia.org", "duckduckgo.com", "youtube.com")
                                ):
                                    if netloc not in domain_meta:
                                        domain_meta[netloc] = {"company_name": netloc.split(".")[0].capitalize(), "from_ai": False}
            except Exception:
                continue

    default_title = query_spec["titles"][0] if query_spec["titles"] else "Decision Maker"
    sem = asyncio.Semaphore(4)
    async with httpx.AsyncClient(timeout=5.0, follow_redirects=True) as shared_client:
        async def _bounded_scrape(dom: str, meta: Dict[str, Any]) -> List[Dict[str, Any]]:
            async with sem:
                return await _scrape_domain_contacts(
                    dom, meta, default_title=default_title, hunter_key=hunter_key, client=shared_client
                )

        batches = await asyncio.gather(
            *[_bounded_scrape(dom, meta) for dom, meta in list(domain_meta.items())[:10]]
        )
    leads: List[Dict[str, Any]] = []
    for sub in batches:
        leads.extend(sub)
        if len(leads) >= max_results:
            break
    return leads[:max_results]


async def discover_leads_hybrid(
    icp_blueprint: Dict[str, Any],
    business_summary: Optional[Dict[str, Any]] = None,
    byok_keys: Optional[Dict[str, str]] = None,
    seed_domains: Optional[List[str]] = None,
    limit: int = 25,
) -> Dict[str, Any]:
    settings = get_settings()
    byok = byok_keys or {}
    apollo_key = byok.get("apollo_api_key") or settings.APOLLO_API_KEY
    hunter_key = byok.get("hunter_api_key") or settings.HUNTER_API_KEY

    query_spec = translate_icp_to_queries(icp_blueprint)
    collected: List[Dict[str, Any]] = []
    sources_used: List[str] = []

    # 1. Apollo API (when configured)
    if apollo_key:
        apollo_leads = await _fetch_apollo_leads(apollo_key, query_spec, limit)
        if apollo_leads:
            collected.extend(apollo_leads)
            sources_used.append("apollo")

    # 2. AI Problem-Solution Prospect Matching + Live Web/MX Verification
    if len(collected) < limit:
        remaining = limit - len(collected)
        ai_companies = []
        if not seed_domains:
            ai_companies = await _ai_discover_target_companies(
                icp_blueprint=icp_blueprint,
                business_summary=business_summary or {},
                byok_keys=byok,
                count=min(remaining, 12),
            )
            if ai_companies:
                sources_used.append("ai_problem_match")

        web_leads = await _open_source_web_discovery(
            query_spec=query_spec,
            seed_domains=seed_domains or [],
            ai_companies=ai_companies,
            hunter_key=hunter_key,
            max_results=remaining,
        )
        if web_leads:
            collected.extend(web_leads)
            sources_used.append("hunter+web_discovery" if hunter_key else "web_discovery")

    # Deduplicate & micro-enrich top leads
    deduped: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    for item in collected:
        em = item["email"].strip().lower()
        if em in seen:
            continue
        seen.add(em)
        deduped.append(item)

    enrich_sem = asyncio.Semaphore(3)

    async def _enrich(lead: Dict[str, Any]) -> Dict[str, Any]:
        site = lead.get("company_website")
        async with enrich_sem:
            enr = await micro_enrich_company_website(site) if site else {}
        if lead.get("match_reason"):
            enr["match_reason"] = lead["match_reason"]
        lead["enrichment_data"] = enr
        return lead

    if deduped:
        deduped = list(await asyncio.gather(*[_enrich(l) for l in deduped[:limit]]))

    return {
        "query_spec": query_spec,
        "sources_used": sources_used,
        "leads": deduped,
    }
