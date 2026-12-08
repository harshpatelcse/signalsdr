from __future__ import annotations

import asyncio
import csv
import io
import json
import re
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import quote_plus, unquote, urlparse

import httpx
from bs4 import BeautifulSoup

from app.core.config import get_settings
from app.services.llm_router import complete_json
from app.services.scraper import infer_timezone_from_domain_and_text, micro_enrich_company_website
from app.services.signals import compute_icp_fit_score, run_company_signal_radar
from app.services.verifier import (
    classify_email_role,
    generate_email_permutations,
    lookup_mx_hosts,
    verify_email_address,
)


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


CONSUMER_OR_COMPETITOR_EDUCATION_DOMAINS = {
    "coursera.org", "codecademy.com", "khanacademy.org", "udemy.com", "edx.org",
    "udacity.com", "pluralsight.com", "datacamp.com", "brilliant.org", "duolingo.com",
    "leetcode.com", "hackerrank.com", "geeksforgeeks.org", "w3schools.com",
    "freecodecamp.org", "scaler.com", "upgrad.com", "simplilearn.com", "skillshare.com",
}

INDIVIDUAL_AUDIENCE_TERMS = (
    "student", "students", "cs student", "cs students", "college student",
    "undergraduate", "undergraduates", "learner", "learners", "job seeker",
    "job seekers", "candidate", "candidates", "freelancer", "freelancers",
    "consumer", "consumers", "b2c",
)

ORG_ROLE_QUALIFIERS = (
    "dean", "chair", "head", "director", "professor", "faculty", "president",
    "organizer", "coordinator", "lead", "founder", "vp", "manager", "advisor",
    "counselor", "placement", "club", "chapter", "society", "department",
)


def extract_own_domains(
    business_summary: Optional[Dict[str, Any]] = None,
    source_urls: Optional[List[str]] = None,
) -> Set[str]:
    domains: Set[str] = set()
    for raw in source_urls or []:
        s = str(raw or "").strip().lower()
        if not s:
            continue
        parsed = urlparse(s if s.startswith("http") else f"https://{s}")
        dom = parsed.netloc.lower().lstrip("www.")
        if dom and "." in dom:
            domains.add(dom)
    bs = business_summary or {}
    for key in ("website", "domain", "company_domain"):
        val = str(bs.get(key) or "").strip().lower()
        if val:
            parsed = urlparse(val if val.startswith("http") else f"https://{val}")
            dom = parsed.netloc.lower().lstrip("www.")
            if dom and "." in dom:
                domains.add(dom)
    return domains


def detect_audience_scope(
    icp_blueprint: Dict[str, Any],
    business_summary: Optional[Dict[str, Any]] = None,
) -> Tuple[str, str]:
    """
    Detects whether the locked ICP targets B2B companies or B2C/student individuals.
    When an individual/student audience is detected, pivots B2B outreach toward
    institutional/campus partners rather than scraping personal consumer emails
    or matching competitor education platforms.
    """
    explicit = str(icp_blueprint.get("audience_mode") or "").strip().upper()
    personas = [str(p).strip().lower() for p in (icp_blueprint.get("buyer_personas") or [])]
    has_individual_persona = any(
        any(term in p for term in INDIVIDUAL_AUDIENCE_TERMS)
        and not any(q in p for q in ORG_ROLE_QUALIFIERS)
        for p in personas
    )
    if explicit in ("B2C_INDIVIDUAL", "B2B2C_PARTNERS") or has_individual_persona:
        mode = explicit if explicit in ("B2C_INDIVIDUAL", "B2B2C_PARTNERS") else "B2B2C_PARTNERS"
        notice = (
            "Your target audience is individual/student end-users. SignalSDR is a B2B outbound engine "
            "(it does not scrape personal @gmail.com student accounts), so discovery targets B2B student "
            "distribution partners (university CS departments, coding clubs, hackathon orgs & bootcamps) "
            "and filters out competing EdTech platforms. For direct student signups, use Import CSV in Leads."
        )
        return mode, notice
    return "B2B", ""


def is_excluded_target_domain(
    domain: str,
    company_name: str = "",
    match_reason: str = "",
    own_domains: Optional[Set[str]] = None,
    icp_blueprint: Optional[Dict[str, Any]] = None,
    business_summary: Optional[Dict[str, Any]] = None,
    audience_mode: str = "B2B",
) -> bool:
    dom = (domain or "").strip().lower().lstrip("www.")
    if not dom or "." not in dom:
        return True
    for own in own_domains or set():
        if dom == own or dom.endswith("." + own):
            return True

    sender_blob = " ".join(
        [
            str((business_summary or {}).get("company_name") or ""),
            str((business_summary or {}).get("product_summary") or ""),
            " ".join(str(x) for x in ((icp_blueprint or {}).get("excluded_competitor_keywords") or [])),
        ]
    ).lower()

    is_ed_sender = any(
        k in sender_blob
        for k in ("student", "coding", "course", "tutorial", "roadmap", "learn", "education", "edtech", "skill", "bootcamp", "quiz")
    )
    if audience_mode != "B2B" or is_ed_sender:
        if any(dom == bad or dom.endswith("." + bad) for bad in CONSUMER_OR_COMPETITOR_EDUCATION_DOMAINS):
            return True

    excl_kws = [
        str(k).strip().lower()
        for k in ((icp_blueprint or {}).get("excluded_competitor_keywords") or [])
        if str(k).strip()
    ]
    cand_blob = f"{dom} {company_name} {match_reason}".lower()
    if any(kw in cand_blob for kw in excl_kws):
        return True

    own_name = str((business_summary or {}).get("company_name") or "").strip().lower()
    if own_name and len(own_name) >= 3 and own_name in company_name.lower():
        return True

    return False


def translate_icp_to_queries(
    icp_blueprint: Dict[str, Any],
    audience_mode: str = "B2B",
) -> Dict[str, Any]:
    if audience_mode != "B2B":
        titles = ["CS Club President", "Department Chair", "Hackathon Organizer", "Career Services Director"]
        industries = ["University Computer Science Department", "Student Coding Club", "College Hackathon", "Coding Bootcamp"]
        geographies = icp_blueprint.get("geographies") or ["Worldwide"]
        keywords = ["university computer science club", "ACM student chapter", "college hackathon", "coding bootcamp"]
    else:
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


async def _discover_github_companies(query_spec: Dict[str, Any], limit: int = 5) -> List[Dict[str, Any]]:
    """
    Zero-key open B2B discovery via GitHub public repositories + org profiles.
    Finds real companies with public homepages and published org contact emails.
    """
    keywords = " ".join((query_spec.get("keywords") or query_spec.get("industries") or ["SaaS"])[:2])
    out: List[Dict[str, Any]] = []
    seen_domains: Set[str] = set()
    try:
        async with httpx.AsyncClient(timeout=4.5, follow_redirects=True) as client:
            resp = await client.get(
                "https://api.github.com/search/repositories",
                params={"q": f"{keywords} stars:>80", "sort": "stars", "per_page": min(limit + 3, 8)},
                headers={"User-Agent": "SignalSDR/1.0", "Accept": "application/vnd.github+json"},
            )
            if resp.status_code != 200:
                return []
            items = resp.json().get("items") or []
            candidates: List[Tuple[Dict[str, Any], Dict[str, Any], str]] = []
            for repo in items:
                owner = repo.get("owner") or {}
                if owner.get("type") != "Organization":
                    continue
                homepage = str(repo.get("homepage") or "").strip()
                dom = urlparse(homepage).netloc.lower().lstrip("www.") if homepage.startswith("http") else ""
                if not dom or "." not in dom or dom in seen_domains or "github.com" in dom:
                    continue
                seen_domains.add(dom)
                candidates.append((repo, owner, dom))
                if len(candidates) >= limit:
                    break

            async def _fetch_org_email(login: Optional[str]) -> str:
                if not login:
                    return ""
                try:
                    org_resp = await client.get(
                        f"https://api.github.com/orgs/{login}",
                        headers={"User-Agent": "SignalSDR/1.0", "Accept": "application/vnd.github+json"},
                    )
                    if org_resp.status_code == 200:
                        raw_em = str(org_resp.json().get("email") or "").strip().lower()
                        if "@" in raw_em and not raw_em.endswith(("example.com", ".example")):
                            return raw_em
                except Exception:
                    pass
                return ""

            org_emails = await asyncio.gather(*[_fetch_org_email(owner.get("login")) for _, owner, _ in candidates])
            for (repo, owner, dom), org_email in zip(candidates, org_emails):
                out.append(
                    {
                        "company_name": str(owner.get("login") or dom.split(".")[0]).capitalize(),
                        "domain": dom,
                        "target_job_title": (query_spec.get("titles") or ["CTO"])[0],
                        "match_reason": f"Open-source / B2B org found via GitHub matching '{keywords}': {str(repo.get('description') or '')[:110]}",
                        "known_email": org_email,
                        "from_github": True,
                        "from_ai": False,
                    }
                )
    except Exception:
        return []
    return out


async def _discover_clearbit_companies(query_spec: Dict[str, Any], limit: int = 3) -> List[Dict[str, Any]]:
    """Zero-key B2B company domain lookup via Clearbit public autocomplete endpoint."""
    terms = (query_spec.get("keywords") or query_spec.get("industries") or ["software"])[:2]
    out: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            for term in terms:
                resp = await client.get(
                    "https://autocomplete.clearbit.com/v1/companies/suggest",
                    params={"query": str(term)[:50]},
                )
                if resp.status_code != 200:
                    continue
                for item in resp.json() or []:
                    dom = str(item.get("domain") or "").strip().lower().lstrip("www.")
                    name = str(item.get("name") or "").strip()
                    if not dom or "." not in dom or dom in seen:
                        continue
                    seen.add(dom)
                    out.append(
                        {
                            "company_name": name or dom.split(".")[0].capitalize(),
                            "domain": dom,
                            "target_job_title": (query_spec.get("titles") or ["Head of Growth"])[0],
                            "match_reason": f"Matched B2B company directory profile ({name or dom}) for '{term}'.",
                            "from_directory": True,
                            "from_ai": False,
                        }
                    )
                    if len(out) >= limit:
                        return out
    except Exception:
        return out
    return out


async def _discover_hn_companies(query_spec: Dict[str, Any], limit: int = 4) -> List[Dict[str, Any]]:
    """Zero-key startup discovery via HackerNews Algolia Show-HN public search."""
    keywords = " ".join((query_spec.get("keywords") or query_spec.get("industries") or ["B2B SaaS"])[:2])
    out: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://hn.algolia.com/api/v1/search",
                params={"query": keywords, "tags": "show_hn", "hitsPerPage": min(limit + 3, 8)},
            )
            if resp.status_code != 200:
                return []
            for hit in resp.json().get("hits") or []:
                url = str(hit.get("url") or "")
                if not url.startswith("http"):
                    continue
                dom = urlparse(url).netloc.lower().lstrip("www.")
                if not dom or "." not in dom or dom in seen or any(b in dom for b in ("github.com", "youtube.com", "ycombinator.com", "medium.com")):
                    continue
                seen.add(dom)
                out.append(
                    {
                        "company_name": dom.split(".")[0].capitalize(),
                        "domain": dom,
                        "target_job_title": (query_spec.get("titles") or ["Founder"])[0],
                        "match_reason": f"Matched Show-HN launch ({str(hit.get('title') or '')[:90]}) for '{keywords}'.",
                        "from_directory": True,
                        "from_ai": False,
                    }
                )
                if len(out) >= limit:
                    break
    except Exception:
        return []
    return out


async def _discover_github_student_orgs(query_spec: Dict[str, Any], limit: int = 6) -> List[Dict[str, Any]]:
    """
    Zero-key discovery of real CS student chapters, developer clubs, and hackathon orgs
    via GitHub search + public HTML org profiles (avoids REST /orgs/ 60/hr IP quota).
    """
    queries = ["type:org acm student", "type:org hackathon", "type:org gdsc"]
    out: List[Dict[str, Any]] = []
    seen_domains: Set[str] = set()
    email_re = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
    social_hosts = ("github.com", "twitter.com", "x.com", "instagram.com", "youtube.com", "linkedin.com", "facebook.com", "discord.gg", "t.me")
    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
            search_resps = await asyncio.gather(
                *[
                    client.get(
                        "https://api.github.com/search/users",
                        params={"q": q, "per_page": 5},
                        headers={"User-Agent": "SignalSDR/1.0", "Accept": "application/vnd.github+json"},
                    )
                    for q in queries
                ],
                return_exceptions=True,
            )
            logins: List[str] = []
            seen_logins: Set[str] = set()
            for r in search_resps:
                if isinstance(r, Exception) or r.status_code != 200:
                    continue
                for item in r.json().get("items") or []:
                    lg = str(item.get("login") or "").strip()
                    if lg and lg not in seen_logins:
                        seen_logins.add(lg)
                        logins.append(lg)

            # Fallback to search/repositories if search/users is throttled
            if not logins:
                repo_resp = await client.get(
                    "https://api.github.com/search/repositories",
                    params={"q": "acm student chapter OR hackathon stars:>5", "per_page": 8},
                    headers={"User-Agent": "SignalSDR/1.0", "Accept": "application/vnd.github+json"},
                )
                if repo_resp.status_code == 200:
                    for repo in repo_resp.json().get("items") or []:
                        owner = repo.get("owner") or {}
                        lg = str(owner.get("login") or "").strip()
                        if owner.get("type") == "Organization" and lg and lg not in seen_logins:
                            seen_logins.add(lg)
                            logins.append(lg)

            async def _fetch_org_html(lg: str) -> Optional[Dict[str, Any]]:
                try:
                    resp = await client.get(
                        f"https://github.com/{lg}",
                        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"},
                    )
                    if resp.status_code != 200:
                        return None
                    soup = BeautifulSoup(resp.text[:160_000], "html.parser")
                    title_el = soup.select_one("h1, span.p-name")
                    name = (title_el.get_text(" ", strip=True) if title_el else "") or lg
                    blog = ""
                    for a in soup.select('a[itemprop="url"], a[rel*="nofollow"]'):
                        href = str(a.get("href") or "").strip()
                        if not href.startswith("http"):
                            continue
                        netloc = urlparse(href).netloc.lower().lstrip("www.")
                        if netloc and not any(sh in netloc for sh in social_hosts):
                            blog = href
                            break
                    emails = [
                        em.lower()
                        for em in email_re.findall(resp.text[:160_000])
                        if "github" not in em.lower() and "noreply" not in em.lower()
                    ]
                    email = emails[0] if emails else ""
                    return {"login": lg, "name": name, "blog": blog, "email": email}
                except Exception:
                    return None

            org_datas = await asyncio.gather(*[_fetch_org_html(lg) for lg in logins[:12]])
            for odata in org_datas:
                if not odata:
                    continue
                blog = odata["blog"]
                email = odata["email"]
                raw_dom = ""
                if blog:
                    raw_dom = urlparse(blog).netloc.lower().lstrip("www.")
                if (not raw_dom or "." not in raw_dom) and "@" in email:
                    raw_dom = email.split("@", 1)[1].lower().lstrip("www.")
                if not raw_dom or "." not in raw_dom or raw_dom in seen_domains:
                    continue
                seen_domains.add(raw_dom)
                name = odata["name"]
                out.append(
                    {
                        "company_name": name,
                        "domain": raw_dom,
                        "target_job_title": (query_spec.get("titles") or ["CS Club President"])[0],
                        "match_reason": f"Student/developer community organization ({name}) active on GitHub.",
                        "known_email": email if "@" in email else "",
                        "from_github": True,
                        "from_ai": False,
                    }
                )
                if len(out) >= limit:
                    break
    except Exception:
        return []
    return out


async def _discover_osm_local_companies(query_spec: Dict[str, Any], limit: int = 3) -> List[Dict[str, Any]]:
    """Zero-key regional/local B2B business discovery via OpenStreetMap Overpass API."""
    geos = [str(g).lower() for g in (query_spec.get("geographies") or [])]
    inds = " ".join(str(i).lower() for i in (query_spec.get("industries") or []) + (query_spec.get("keywords") or []))
    # Activate primarily when local SMB/service keywords or regional cities appear
    local_triggers = (
        "agency", "clinic", "dental", "medical", "logistics", "real estate", "law",
        "consulting", "retail", "restaurant", "studio", "local", "brand", "website",
        "web", "business", "shop", "store", "salon", "fitness", "service",
    )
    if not any(k in inds for k in local_triggers):
        return []

    bbox = "37.70,-122.52,37.82,-122.36"
    if any("london" in g or "uk" in g for g in geos):
        bbox = "51.48,-0.18,51.55,-0.05"
    elif any("new york" in g or "nyc" in g for g in geos):
        bbox = "40.70,-74.02,40.78,-73.93"
    elif any("india" in g or "bengaluru" in g or "bangalore" in g or "mumbai" in g for g in geos):
        bbox = "12.90,77.52,13.02,77.68"

    q = f'[out:json][timeout:6];(node["website"]["name"]({bbox});way["website"]["name"]({bbox}););out body {min(limit + 8, 15)};'
    out: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post("https://overpass-api.de/api/interpreter", data={"data": q})
            if resp.status_code != 200:
                return []
            for el in resp.json().get("elements") or []:
                tags = el.get("tags") or {}
                site = str(tags.get("website") or tags.get("contact:website") or "").strip()
                name = str(tags.get("name") or "").strip()
                if not site or not name:
                    continue
                parsed = urlparse(site if site.startswith("http") else f"https://{site}")
                dom = parsed.netloc.lower().lstrip("www.")
                if not dom or "." not in dom or dom in seen:
                    continue
                seen.add(dom)
                out.append(
                    {
                        "company_name": name,
                        "domain": dom,
                        "target_job_title": (query_spec.get("titles") or ["Founder"])[0],
                        "match_reason": f"Local/regional B2B business discovered via OpenStreetMap ({name}).",
                        "known_email": str(tags.get("email") or tags.get("contact:email") or "").strip().lower(),
                        "from_ai": False,
                    }
                )
                if len(out) >= limit:
                    break
    except Exception:
        return []
    return out


async def _ai_discover_target_companies(
    icp_blueprint: Dict[str, Any],
    business_summary: Dict[str, Any],
    byok_keys: Optional[Dict[str, str]] = None,
    count: int = 10,
    own_domains: Optional[Set[str]] = None,
    audience_mode: str = "B2B",
) -> List[Dict[str, Any]]:
    """
    Uses AI to identify real B2B target companies (or B2B student/community partner organizations
    when end-users are students/individuals) while explicitly excluding direct competitors.
    """
    problem = icp_blueprint.get("primary_pain_point") or "Manual, inefficient workflows"
    solution = icp_blueprint.get("value_proposition") or business_summary.get("product_summary") or ""
    own_name = business_summary.get("company_name") or "Our company"
    industries = icp_blueprint.get("target_industries") or ["B2B SaaS"]
    geographies = icp_blueprint.get("geographies") or ["United States"]
    personas = icp_blueprint.get("buyer_personas") or ["Founder", "Head of Growth"]
    excluded_kws = icp_blueprint.get("excluded_competitor_keywords") or []

    partner_guidance = ""
    if audience_mode != "B2B":
        partner_guidance = (
            "\nAUDIENCE PIVOT (B2B2C DISTRIBUTION PARTNERS): Because the end-users are individual students/consumers, "
            "DO NOT list consumer EdTech platforms or competitors (NO Coursera, Codecademy, Khan Academy, Udemy, edX, LeetCode). "
            "Instead, list ONLY real student-facing organizations/institutions that host or guide that audience — e.g., "
            "University Computer Science student clubs (ACM/IEEE/GDSC chapters), college hackathon organizations (like HackMIT, TreeHacks, MHacks), "
            "university CS departments/career centers, or technical training bootcamps with real organization domains."
        )

    system = (
        "You are a B2B outbound researcher. Identify real target buyer or partner organizations with valid public websites "
        "and NEVER suggest direct competitors or platforms offering a similar solution."
    )
    user = f"""
Based on this offer, list {min(count, 12)} real target organizations that should BUY or PARTNER with us.
CRITICAL RULES:
1. NEVER return direct competitors or companies selling a similar product/platform as OUR COMPANY ({own_name}).
2. NEVER return our own domain ({sorted(own_domains or [])}).
3. Every domain must be a real, verifiable organization whose decision-maker or coordinator genuinely wants to evaluate or distribute our solution.{partner_guidance}

OUR COMPANY: {own_name}
PROBLEM WE SOLVE: {problem}
OUR SOLUTION: {solution}
TARGET BUYER / PARTNER INDUSTRIES: {json.dumps(industries)}
TARGET GEOGRAPHIES: {json.dumps(geographies)}
TARGET PERSONAS / ROLES: {json.dumps(personas)}
EXCLUDED COMPETITOR CATEGORIES: {json.dumps(excluded_kws)}

Output JSON:
{{
  "companies": [
    {{
      "company_name": "string",
      "domain": "example.org",
      "target_job_title": "CS Club President or VP of Sales",
      "match_reason": "1-sentence explanation of why they are a BUYER/PARTNER (not a competitor)"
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
            cname = str(c.get("company_name") or dom.split(".")[0].capitalize()).strip()
            reason = str(c.get("match_reason") or "").strip()
            if is_excluded_target_domain(
                dom,
                company_name=cname,
                match_reason=reason,
                own_domains=own_domains,
                icp_blueprint=icp_blueprint,
                business_summary=business_summary,
                audience_mode=audience_mode,
            ):
                continue
            cleaned.append(
                {
                    "company_name": cname,
                    "domain": dom,
                    "target_job_title": str(c.get("target_job_title") or personas[0]).strip(),
                    "match_reason": reason,
                    "from_ai": True,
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
    known_email = str(company_meta.get("known_email") or "").strip().lower()
    mx_domain = known_email.split("@", 1)[1] if "@" in known_email else dom
    mx_hosts = await lookup_mx_hosts(mx_domain)
    if not mx_hosts and mx_domain != dom:
        mx_hosts = await lookup_mx_hosts(dom)
    if not mx_hosts:
        return []

    found_leads: List[Dict[str, Any]] = []
    seen_emails: Set[str] = set()
    match_reason = company_meta.get("match_reason") or ""
    company_name = company_meta.get("company_name") or dom.split(".")[0].capitalize()
    job_title = company_meta.get("target_job_title") or default_title

    if known_email and "@" in known_email:
        seen_emails.add(known_email)
        found_leads.append(
            {
                "email": known_email,
                "first_name": "",
                "last_name": "",
                "job_title": job_title,
                "company_name": company_name,
                "company_website": f"https://{dom}",
                "match_reason": match_reason,
                "source": "github_api",
            }
        )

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

        for path in ("", "/contact", "/about", "/team"):
            if found_leads and path in ("/about", "/team"):
                break
            url = f"https://{dom}{path}"
            try:
                resp = await _get(url)
                if not resp or resp.status_code >= 400:
                    continue
                decoded_text = unquote(resp.text[:150_000])
                for em in email_re.findall(decoded_text):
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
    own_domains: Optional[Set[str]] = None,
    icp_blueprint: Optional[Dict[str, Any]] = None,
    business_summary: Optional[Dict[str, Any]] = None,
    audience_mode: str = "B2B",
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
        if dom not in domain_meta:
            domain_meta[dom] = {"from_ai": False, **c}
        elif c.get("known_email") and not domain_meta[dom].get("known_email"):
            domain_meta[dom]["known_email"] = c["known_email"]

    if len(domain_meta) < 5:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        }
        for q in query_spec["web_queries"][:2]:
            try:
                async with httpx.AsyncClient(timeout=4.5, follow_redirects=True) as client:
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
                                    if is_excluded_target_domain(
                                        netloc,
                                        own_domains=own_domains,
                                        icp_blueprint=icp_blueprint,
                                        business_summary=business_summary,
                                        audience_mode=audience_mode,
                                    ):
                                        continue
                                    if netloc not in domain_meta:
                                        domain_meta[netloc] = {"company_name": netloc.split(".")[0].capitalize(), "from_ai": False}
            except Exception:
                continue

    default_title = query_spec["titles"][0] if query_spec["titles"] else "Decision Maker"
    sem = asyncio.Semaphore(5)
    domain_cap = min(max(max_results + 3, 6), 10)
    async with httpx.AsyncClient(timeout=4.0, follow_redirects=True) as shared_client:
        async def _bounded_scrape(dom: str, meta: Dict[str, Any]) -> List[Dict[str, Any]]:
            async with sem:
                try:
                    return await asyncio.wait_for(
                        _scrape_domain_contacts(
                            dom, meta, default_title=default_title, hunter_key=hunter_key, client=shared_client
                        ),
                        timeout=7.5,
                    )
                except Exception:
                    return []

        batches = await asyncio.gather(
            *[_bounded_scrape(dom, meta) for dom, meta in list(domain_meta.items())[:domain_cap]]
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
    source_urls: Optional[List[str]] = None,
) -> Dict[str, Any]:
    settings = get_settings()
    byok = byok_keys or {}
    apollo_key = byok.get("apollo_api_key") or settings.APOLLO_API_KEY
    hunter_key = byok.get("hunter_api_key") or settings.HUNTER_API_KEY

    own_domains = extract_own_domains(business_summary, source_urls)
    audience_mode, audience_notice = detect_audience_scope(icp_blueprint, business_summary)
    query_spec = translate_icp_to_queries(icp_blueprint, audience_mode=audience_mode)
    collected: List[Dict[str, Any]] = []
    sources_used: List[str] = []

    # 1. Apollo API (when configured for B2B)
    if apollo_key and audience_mode == "B2B":
        apollo_leads = await _fetch_apollo_leads(apollo_key, query_spec, limit)
        if apollo_leads:
            collected.extend(apollo_leads)
            sources_used.append("apollo")

    # 2. AI Buyer/Partner Matching + Open Search (skip startup/product directories when targeting student/community partners)
    if len(collected) < limit:
        remaining = limit - len(collected)
        ai_companies: List[Dict[str, Any]] = []
        if not seed_domains:
            ai_task = _ai_discover_target_companies(
                icp_blueprint=icp_blueprint,
                business_summary=business_summary or {},
                byok_keys=byok,
                count=min(remaining, 10),
                own_domains=own_domains,
                audience_mode=audience_mode,
            )
            if audience_mode == "B2B":
                gh_task = _discover_github_companies(query_spec, limit=3)
                hn_task = _discover_hn_companies(query_spec, limit=3)
                cb_task = _discover_clearbit_companies(query_spec, limit=3)
                osm_task = _discover_osm_local_companies(query_spec, limit=3)
                ai_res, gh_res, hn_res, cb_res, osm_res = await asyncio.gather(
                    ai_task, gh_task, hn_task, cb_task, osm_task
                )
            else:
                stu_task = _discover_github_student_orgs(query_spec, limit=max(remaining, 5))
                ai_res, gh_res = await asyncio.gather(ai_task, stu_task)
                hn_res, cb_res, osm_res = [], [], []

            def _keep_filtered(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
                return [
                    it
                    for it in items
                    if not is_excluded_target_domain(
                        it.get("domain", ""),
                        company_name=it.get("company_name", ""),
                        match_reason=it.get("match_reason", ""),
                        own_domains=own_domains,
                        icp_blueprint=icp_blueprint,
                        business_summary=business_summary,
                        audience_mode=audience_mode,
                    )
                ]

            ai_res = _keep_filtered(ai_res)
            gh_res = _keep_filtered(gh_res)
            hn_res = _keep_filtered(hn_res)
            cb_res = _keep_filtered(cb_res)
            osm_res = _keep_filtered(osm_res)

            if ai_res:
                ai_companies.extend(ai_res)
                sources_used.append("ai_partner_match" if audience_mode != "B2B" else "ai_problem_match")
            if gh_res:
                ai_companies.extend(gh_res)
                sources_used.append("github_api")
            if hn_res:
                ai_companies.extend(hn_res)
                sources_used.append("hackernews_algolia")
            if cb_res:
                ai_companies.extend(cb_res)
                sources_used.append("clearbit_public")
            if osm_res:
                ai_companies.extend(osm_res)
                sources_used.append("osm_overpass")

        web_leads = await _open_source_web_discovery(
            query_spec=query_spec,
            seed_domains=seed_domains or [],
            ai_companies=ai_companies,
            hunter_key=hunter_key,
            max_results=remaining,
            own_domains=own_domains,
            icp_blueprint=icp_blueprint,
            business_summary=business_summary,
            audience_mode=audience_mode,
        )
        if web_leads:
            collected.extend(web_leads)
            sources_used.append("hunter+web_discovery" if hunter_key else "web_discovery")

    # Deduplicate & micro-enrich top leads + live Signal Radar & Evidence Ledger
    deduped: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    for item in collected:
        em = item["email"].strip().lower()
        if em in seen:
            continue
        seen.add(em)
        deduped.append(item)

    enrich_sem = asyncio.Semaphore(5)
    radar_cache: Dict[str, Dict[str, Any]] = {}

    async def _enrich(lead: Dict[str, Any]) -> Dict[str, Any]:
        site = lead.get("company_website") or ""
        dom = urlparse(site).netloc.lower().lstrip("www.") if site.startswith("http") else ""
        async with enrich_sem:
            enr = await micro_enrich_company_website(site) if site else {}
            raw_html = enr.pop("raw_html_head", "") if isinstance(enr, dict) else ""
            if dom:
                if dom not in radar_cache:
                    try:
                        radar_cache[dom] = await asyncio.wait_for(
                            run_company_signal_radar(
                                dom, company_name=lead.get("company_name") or "", html=raw_html, include_aeo=True
                            ),
                            timeout=5.0,
                        )
                    except Exception:
                        radar_cache[dom] = {"domain": dom, "evidence_ledger": [], "signals_summary": ""}
                radar = radar_cache[dom]
            else:
                radar = {}

        if lead.get("match_reason"):
            enr["match_reason"] = lead["match_reason"]
        if radar.get("hiring_signal"):
            enr["hiring_signal"] = radar["hiring_signal"]
        if radar.get("aeo_finding"):
            enr["aeo_finding"] = radar["aeo_finding"]
        if radar.get("signals_summary"):
            existing_sig = enr.get("signals_summary") or ""
            enr["signals_summary"] = "; ".join(s for s in (radar["signals_summary"], existing_sig) if s)[:500]
        if radar.get("ats"):
            enr["ats"] = radar["ats"]
        if radar.get("aeo"):
            enr["aeo"] = radar["aeo"]

        evidence = list(radar.get("evidence_ledger") or [])
        if lead.get("match_reason"):
            evidence.append(
                {
                    "category": "icp_match",
                    "claim": lead["match_reason"],
                    "source_url": site or f"https://{dom}" if dom else "",
                    "confidence": "MEDIUM",
                }
            )
        if enr.get("tech_stack"):
            evidence.append(
                {
                    "category": "tech_stack",
                    "claim": f"Detected stack: {', '.join(enr['tech_stack'][:6])}",
                    "source_url": site,
                    "confidence": "HIGH",
                }
            )

        lead["enrichment_data"] = enr
        lead["evidence_ledger"] = evidence[:8]
        lead["lead_timezone"] = enr.get("inferred_timezone") or infer_timezone_from_domain_and_text(dom, "")
        lead["icp_fit_score"] = compute_icp_fit_score(
            icp_blueprint,
            {"company_name": lead.get("company_name"), "match_reason": lead.get("match_reason"), "company_summary": enr.get("company_summary")},
            {**enr, **radar},
            verification_confidence=75 if not classify_email_role(lead["email"])["is_role"] else 50,
        )
        return lead

    if deduped:
        deduped = list(await asyncio.gather(*[_enrich(l) for l in deduped[:limit]]))
        deduped.sort(key=lambda x: int(x.get("icp_fit_score") or 0), reverse=True)

    return {
        "query_spec": query_spec,
        "sources_used": sources_used,
        "audience_mode": audience_mode,
        "audience_notice": audience_notice,
        "leads": deduped,
    }
