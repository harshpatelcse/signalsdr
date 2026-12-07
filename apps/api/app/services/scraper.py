from __future__ import annotations

import asyncio
import io
import re
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import urljoin, urlparse

import html2text
import httpx
from bs4 import BeautifulSoup
from docx import Document
from pypdf import PdfReader

from app.core.config import get_settings

_browser_semaphore: Optional[asyncio.Semaphore] = None


def _get_semaphore() -> asyncio.Semaphore:
    global _browser_semaphore
    if _browser_semaphore is None:
        settings = get_settings()
        _browser_semaphore = asyncio.Semaphore(settings.MAX_BROWSER_PAGES)
    return _browser_semaphore


def normalize_url(url: str) -> str:
    raw = url.strip()
    if not raw:
        return ""
    if not raw.startswith(("http://", "https://")):
        raw = f"https://{raw}"
    return raw


def _detect_buying_signals(html: str) -> Dict[str, Any]:
    lowered = html[:120_000].lower()
    tech_checks = [
        ("Stripe", ("js.stripe.com", "stripe.com")),
        ("Intercom", ("widget.intercom.io", "intercomcdn")),
        ("HubSpot", ("hs-scripts.com", "hubspot")),
        ("Segment", ("cdn.segment.com", "analytics.js")),
        ("PostHog", ("app.posthog.com", "us.i.posthog.com", "posthog")),
        ("Zendesk", ("static.zdassets.com", "zendesk")),
        ("Calendly", ("assets.calendly.com", "calendly.com")),
        ("Mixpanel", ("cdn.mxpnl.com", "mixpanel")),
        ("Shopify", ("cdn.shopify.com", "myshopify.com")),
        ("Next.js", ("_next/static", "__next")),
    ]
    tech_stack = [name for name, needles in tech_checks if any(n in lowered for n in needles)]
    signals: List[str] = []
    if tech_stack:
        signals.append(f"Runs {', '.join(tech_stack[:4])}")
    if any(k in lowered for k in ("/careers", "we're hiring", "we are hiring", "open positions")):
        signals.append("Actively hiring")
    if any(k in lowered for k in ("book a demo", "request a demo", "schedule a demo")):
        signals.append("Demo-led sales motion")
    return {
        "tech_stack": tech_stack[:6],
        "signals_summary": "; ".join(signals),
    }


def _html_to_clean_markdown(html: str, base_url: str = "") -> Tuple[str, Dict[str, Any]]:
    signals = _detect_buying_signals(html)
    soup = BeautifulSoup(html, "html.parser")
    title = (soup.title.string or "").strip() if soup.title and soup.title.string else ""
    meta_desc = ""
    meta_tag = soup.find("meta", attrs={"name": re.compile("^description$", re.I)})
    if meta_tag and meta_tag.get("content"):
        meta_desc = str(meta_tag["content"]).strip()

    h1_el = soup.find("h1")
    h1_text = h1_el.get_text(" ", strip=True) if h1_el else ""

    # Discover high-signal internal pages (About, Pricing, Case Studies, Product)
    discovered_links: List[str] = []
    if base_url:
        parsed_base = urlparse(base_url)
        interesting = ("about", "pricing", "case-stud", "customer", "product", "feature", "solution")
        seen: Set[str] = set()
        for a in soup.find_all("a", href=True):
            href = a["href"].strip()
            if href.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            full = urljoin(base_url, href)
            parsed = urlparse(full)
            if parsed.netloc != parsed_base.netloc:
                continue
            path_lower = parsed.path.lower()
            if any(k in path_lower for k in interesting):
                clean_full = f"{parsed.scheme}://{parsed.netloc}{parsed.path}"
                if clean_full not in seen and clean_full.rstrip("/") != base_url.rstrip("/"):
                    seen.add(clean_full)
                    discovered_links.append(clean_full)

    # Strip non-content boilerplate
    for tag in soup(["script", "style", "noscript", "svg", "iframe", "nav", "footer"]):
        tag.decompose()

    converter = html2text.HTML2Text()
    converter.ignore_links = True
    converter.ignore_images = True
    converter.body_width = 0
    md = converter.handle(str(soup))
    md = re.sub(r"\n{3,}", "\n\n", md).strip()

    meta = {
        "title": title,
        "meta_description": meta_desc,
        "headline": h1_text or title,
        "discovered_links": discovered_links[:4],
        "tech_stack": signals["tech_stack"],
        "signals_summary": signals["signals_summary"],
    }
    return md, meta


async def _fetch_with_httpx(url: str, timeout: float = 12.0) -> Optional[str]:
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=timeout) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code < 400 and "text/html" in resp.headers.get("content-type", "text/html"):
                return resp.text
    except Exception:
        return None
    return None


async def _fetch_with_jina_reader(url: str, timeout: float = 15.0) -> Optional[str]:
    """Zero-cost fallback via r.jina.ai for heavily JS-rendered SPAs when Playwright isn't available."""
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=timeout) as client:
            resp = await client.get(f"https://r.jina.ai/{url}", headers={"Accept": "text/plain"})
            if resp.status_code == 200 and len(resp.text.strip()) > 120:
                return resp.text.strip()
    except Exception:
        return None
    return None


async def _fetch_with_playwright_if_installed(url: str) -> Optional[str]:
    """Optional memory-capped Playwright fallback when available in worker image."""
    sem = _get_semaphore()
    async with sem:
        try:
            from playwright.async_api import async_playwright  # type: ignore

            async with async_playwright() as p:
                browser = await p.chromium.launch(headless=True)
                page = await browser.new_page()
                await page.goto(url, wait_until="domcontentloaded", timeout=15000)
                await page.wait_for_timeout(800)
                content = await page.content()
                await browser.close()
                return content
        except Exception:
            return None


async def crawl_website_to_markdown(url: str, max_subpages: int = 3) -> Dict[str, Any]:
    target = normalize_url(url)
    if not target:
        return {"url": url, "markdown": "", "pages_crawled": []}

    html = await _fetch_with_httpx(target)
    pages_crawled: List[str] = []
    sections: List[str] = []
    meta: Dict[str, Any] = {}

    if html:
        md, meta = await asyncio.to_thread(_html_to_clean_markdown, html[:180_000], target)
        if len(md) < 200:
            # SPA fallback: try Playwright, then Jina Reader
            pw_html = await _fetch_with_playwright_if_installed(target)
            if pw_html:
                md, meta = await asyncio.to_thread(_html_to_clean_markdown, pw_html[:180_000], target)
            else:
                jina_md = await _fetch_with_jina_reader(target)
                if jina_md:
                    md = jina_md
        if md:
            pages_crawled.append(target)
            sections.append(f"## Page: {target}\n\n{md[:8000]}")
    else:
        jina_md = await _fetch_with_jina_reader(target)
        if jina_md:
            pages_crawled.append(target)
            sections.append(f"## Page: {target}\n\n{jina_md[:8000]}")

    sublinks = (meta.get("discovered_links") or [])[:max_subpages]
    if sublinks:
        sub_htmls = await asyncio.gather(*[_fetch_with_httpx(link, timeout=8.0) for link in sublinks])
        for link, sub_html in zip(sublinks, sub_htmls):
            if not sub_html:
                continue
            sub_md, _ = await asyncio.to_thread(_html_to_clean_markdown, sub_html[:140_000], link)
            if len(sub_md) > 100:
                pages_crawled.append(link)
                sections.append(f"## Page: {link}\n\n{sub_md[:4000]}")

    combined = "\n\n---\n\n".join(sections).strip()
    return {
        "url": target,
        "markdown": combined[:18000],
        "pages_crawled": pages_crawled,
        "meta": meta,
    }


async def micro_enrich_company_website(url_or_domain: str) -> Dict[str, Any]:
    """Lightweight homepage micro-enrichment per prospect to power hyper-personalization."""
    target = normalize_url(url_or_domain)
    if not target:
        return {}
    html = await _fetch_with_httpx(target, timeout=5.0)
    if not html:
        return {"website": target}
    md, meta = await asyncio.to_thread(_html_to_clean_markdown, html[:120_000], target)
    snippet = " ".join(md.split())[:550]
    return {
        "website": target,
        "title": meta.get("title", ""),
        "headline": meta.get("headline", ""),
        "meta_description": meta.get("meta_description", ""),
        "company_summary": meta.get("meta_description") or snippet or meta.get("headline", ""),
        "tech_stack": meta.get("tech_stack") or [],
        "signals_summary": meta.get("signals_summary") or "",
    }


def parse_uploaded_document(filename: str, content_bytes: bytes) -> str:
    """Parses PDF (pypdf), DOCX (python-docx), or TXT/MD into clean markdown/text."""
    ext = (filename.rsplit(".", 1)[-1] if "." in filename else "").lower()

    if ext == "pdf":
        parts: List[str] = []
        reader = PdfReader(io.BytesIO(content_bytes))
        for idx, page in enumerate(reader.pages):
            txt = (page.extract_text() or "").strip()
            if txt:
                parts.append(f"### Page {idx + 1}\n{txt}")
        return "\n\n".join(parts).strip()

    if ext == "docx":
        doc = Document(io.BytesIO(content_bytes))
        lines: List[str] = []
        for p in doc.paragraphs:
            txt = p.text.strip()
            if txt:
                if p.style and p.style.name.startswith("Heading"):
                    lines.append(f"## {txt}")
                else:
                    lines.append(txt)
        for tbl in doc.tables:
            for row in tbl.rows:
                row_vals = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                if any(row_vals):
                    lines.append(" | ".join(row_vals))
        return "\n".join(lines).strip()

    if ext in ("txt", "md", "markdown", "csv"):
        return content_bytes.decode("utf-8", errors="replace").strip()

    raise ValueError(f"Unsupported file format '.{ext}'. Upload PDF, DOCX, TXT, or MD.")
