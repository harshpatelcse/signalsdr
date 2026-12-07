from __future__ import annotations

import csv
import io
import re
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import quote_plus, urlparse

import httpx
from bs4 import BeautifulSoup

from app.core.config import get_settings
from app.services.scraper import micro_enrich_company_website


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


async def _open_source_web_discovery(
    query_spec: Dict[str, Any],
    seed_domains: List[str],
    hunter_key: str = "",
    max_results: int = 20,
) -> List[Dict[str, Any]]:
    """
    Open-source public web scraper fallback:
    1) Discovers candidate B2B domains via DuckDuckGo HTML search if seed_domains is empty.
    2) Scrapes public /contact, /about, /team pages for publicly listed emails or enriches via Hunter if configured.
    """
    discovered_domains: List[str] = [d.strip().lower() for d in seed_domains if d.strip()]

    if not discovered_domains:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        }
        for q in query_spec["web_queries"][:2]:
            try:
                async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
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
                                    if netloc not in discovered_domains:
                                        discovered_domains.append(netloc)
            except Exception:
                continue
            if len(discovered_domains) >= 8:
                break

    leads: List[Dict[str, Any]] = []
    seen_emails: Set[str] = set()
    email_re = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")

    for dom in discovered_domains[:8]:
        if hunter_key:
            h_leads = await _fetch_hunter_domain_leads(hunter_key, dom, limit=5)
            for hl in h_leads:
                if hl["email"] not in seen_emails:
                    seen_emails.add(hl["email"])
                    leads.append(hl)

        if len(leads) >= max_results:
            break

        # Public page crawl for contact/team emails
        for path in ("", "/contact", "/about", "/team"):
            url = f"https://{dom}{path}"
            try:
                async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
                    resp = await client.get(url)
                    if resp.status_code >= 400:
                        continue
                    found = email_re.findall(resp.text)
                    for em in found:
                        em_l = em.lower()
                        if em_l.endswith((".png", ".jpg", ".jpeg", ".svg", ".webp", ".css", ".js")):
                            continue
                        if em_l in seen_emails:
                            continue
                        seen_emails.add(em_l)
                        local = em_l.split("@", 1)[0]
                        first = local.split(".")[0].capitalize() if "." in local else ""
                        leads.append(
                            {
                                "email": em_l,
                                "first_name": first,
                                "last_name": "",
                                "job_title": query_spec["titles"][0] if query_spec["titles"] else "Team",
                                "company_name": dom.split(".")[0].capitalize(),
                                "company_website": f"https://{dom}",
                                "source": "web_public_discovery",
                            }
                        )
                        if len(leads) >= max_results:
                            break
            except Exception:
                continue
            if len(leads) >= max_results:
                break

    return leads[:max_results]


async def discover_leads_hybrid(
    icp_blueprint: Dict[str, Any],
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

    # 1. Apollo API
    if apollo_key:
        apollo_leads = await _fetch_apollo_leads(apollo_key, query_spec, limit)
        if apollo_leads:
            collected.extend(apollo_leads)
            sources_used.append("apollo")

    # 2. Hunter / Open-Source Web Discovery
    if len(collected) < limit:
        remaining = limit - len(collected)
        web_leads = await _open_source_web_discovery(
            query_spec=query_spec,
            seed_domains=seed_domains or [],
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

    # Lightweight micro-enrichment on up to 25 leads concurrently
    async def _enrich(lead: Dict[str, Any]) -> Dict[str, Any]:
        site = lead.get("company_website")
        if site:
            lead["enrichment_data"] = await micro_enrich_company_website(site)
        else:
            lead["enrichment_data"] = {}
        return lead

    if deduped:
        deduped = list(await asyncio.gather(*[_enrich(l) for l in deduped[:limit]]))

    return {
        "query_spec": query_spec,
        "sources_used": sources_used,
        "leads": deduped,
    }
