from __future__ import annotations

import hashlib
import json
import re
import socket
import asyncio
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.database import get_db_connection, get_pool
from app.core.security import AuthContext, decode_webhook_token, get_current_auth
from app.services.copy_qa import grade_cold_email
from app.services.dns_checker import check_domain_dns_health
from app.services.outbound_webhooks import dispatch_workspace_webhooks
from app.services.scraper import micro_enrich_company_website
from app.services.signals import run_company_signal_radar
from app.services.verifier import (
    fingerprint_mx_provider,
    generate_email_permutations,
    lookup_mx_hosts,
    verify_email_address,
)

router = APIRouter(prefix="/tools", tags=["Free GTM Tools & Signals"])

RESIDENTIAL_OR_CLOUD_ISPS = (
    "comcast", "verizon", "charter", "spectrum", "at&t", "att", "t-mobile", "vodafone",
    "jio", "airtel", "bsnl", "amazon", "amazonaws", "google", "googleusercontent",
    "microsoft", "azure", "digitalocean", "hetzner", "linode", "ovh", "cloudflare",
)


class EmailGraderRequest(BaseModel):
    subject: str = Field(default="", max_length=300)
    body_text: str = Field(min_length=1, max_length=10000)
    target_domain: str = Field(default="", max_length=255)


class PermutatorRequest(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(default="", max_length=80)
    domain: str = Field(min_length=3, max_length=255)
    verify_top: bool = True


class SignalRadarRequest(BaseModel):
    domain_or_url: str = Field(min_length=3, max_length=300)
    company_name: str = Field(default="", max_length=160)


class VisitorPixelRequest(BaseModel):
    token: str = Field(min_length=10, max_length=1000)
    page_path: str = Field(default="/", max_length=500)
    referrer: str = Field(default="", max_length=500)
    company_hint: str = Field(default="", max_length=160)


@router.post("/email-grader")
async def public_grade_cold_email(payload: EmailGraderRequest):
    """Public zero-signup Cold Email Readability, Spam & AI-Slop Grader."""
    return grade_cold_email(
        subject=payload.subject,
        body=payload.body_text,
        target_domain=payload.target_domain,
    )


@router.post("/permutator")
async def public_email_permutator(payload: PermutatorRequest):
    """Public Corporate Email Permutator + Live MX Provider & Gravatar/PGP/GitHub check."""
    clean_dom = re.sub(r"^https?://", "", payload.domain.strip().lower()).split("/")[0].lstrip("www.").lstrip("@")
    if not clean_dom or "." not in clean_dom:
        raise HTTPException(status_code=400, detail="Provide a valid company domain like acme.io")

    perms = generate_email_permutations(payload.first_name, payload.last_name, clean_dom)
    mx_hosts = await lookup_mx_hosts(clean_dom)
    mx_meta = fingerprint_mx_provider(mx_hosts)

    verified_results: List[Dict[str, Any]] = []
    if payload.verify_top and perms and mx_hosts:
        top_emails = [p["email"] for p in perms[:3]]
        checks = await asyncio.gather(
            *[
                verify_email_address(em, perform_smtp_probe=False, check_public_identity=True)
                for em in top_emails
            ]
        )
        check_map = {c["email"]: c for c in checks}
        for p in perms:
            c = check_map.get(p["email"])
            verified_results.append(
                {
                    **p,
                    "verification_status": c["status"] if c else ("MX_VALID" if mx_hosts else "NO_MX"),
                    "confidence": c["confidence"] if c else (70 if mx_hosts else 0),
                    "signals": c["signals"] if c else {},
                }
            )
    else:
        for p in perms:
            verified_results.append(
                {
                    **p,
                    "verification_status": "VALID" if mx_hosts else "INVALID",
                    "confidence": 70 if mx_hosts else 0,
                    "signals": {},
                }
            )

    return {
        "domain": clean_dom,
        "mx_hosts": mx_hosts[:3],
        "mx_provider": mx_meta["provider"],
        "has_secure_gateway": mx_meta["has_secure_gateway"],
        "gateway": mx_meta["gateway"],
        "permutations": verified_results,
    }


@router.post("/signal-radar")
async def public_company_signal_radar(payload: SignalRadarRequest):
    """Public zero-key Buying Signal Radar + Tech Stack + AEO & DNS Audit."""
    raw = payload.domain_or_url.strip()
    parsed = urlparse(raw if raw.startswith("http") else f"https://{raw}")
    dom = parsed.netloc.lower().lstrip("www.")
    if not dom or "." not in dom:
        raise HTTPException(status_code=400, detail="Enter a valid domain or website URL.")

    site_task = micro_enrich_company_website(dom)
    dns_task = check_domain_dns_health(dom)
    site_data, dns_data = await asyncio.gather(site_task, dns_task)
    raw_html = site_data.pop("raw_html_head", "") if isinstance(site_data, dict) else ""
    radar = await run_company_signal_radar(
        dom,
        company_name=payload.company_name or site_data.get("title", "").split("-")[0].strip(),
        html=raw_html,
        include_aeo=True,
    )
    return {
        "domain": dom,
        "site": site_data,
        "radar": radar,
        "dns": dns_data,
    }


@router.post("/visitor-pixel")
async def ingest_visitor_signal(payload: VisitorPixelRequest, request: Request):
    """
    Lightweight B2B website visitor ASN/rDNS de-anonymization receiver.
    Filters out residential broadband and cloud crawlers, recording corporate visits.
    """
    claims = decode_webhook_token(payload.token)
    workspace_id = str(claims.get("workspace_id") or "")
    if not workspace_id:
        raise HTTPException(status_code=401, detail="Invalid pixel token")

    fwd = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    client_ip = fwd or (request.client.host if request.client else "0.0.0.0")
    country = str(request.headers.get("cf-ipcountry") or "")
    ip_hash = hashlib.sha256(f"{workspace_id}:{client_ip}".encode("utf-8")).hexdigest()[:16]

    rdns_host = ""
    if client_ip and client_ip not in ("127.0.0.1", "::1", "0.0.0.0"):
        try:
            rdns_host = await asyncio.wait_for(asyncio.to_thread(lambda: socket.gethostbyaddr(client_ip)[0]), timeout=1.2)
        except Exception:
            rdns_host = ""

    org_label = (payload.company_hint or rdns_host or "").strip()
    if any(isp in org_label.lower() for isp in RESIDENTIAL_OR_CLOUD_ISPS):
        return {"status": "ignored_isp_or_cloud"}

    domain_guess = ""
    if "." in rdns_host:
        parts = rdns_host.lower().split(".")
        if len(parts) >= 2:
            domain_guess = ".".join(parts[-2:])

    if not org_label and not domain_guess:
        return {"status": "anonymous_recorded_only"}

    pool = get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO visitor_signals (workspace_id, ip_hash, company_name, domain, page_path, referrer, country)
            VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
            """,
            workspace_id,
            ip_hash,
            org_label[:160],
            domain_guess[:160],
            payload.page_path[:500],
            payload.referrer[:500],
            country[:16],
        )
        ws = await conn.fetchrow("SELECT outbound_webhooks FROM workspaces WHERE id = $1::uuid", workspace_id)
        if ws and ws["outbound_webhooks"]:
            wh_raw = ws["outbound_webhooks"]
            hooks = json.loads(wh_raw) if isinstance(wh_raw, str) else list(wh_raw)
            await dispatch_workspace_webhooks(
                hooks,
                "visitor.detected",
                {
                    "title": f"Website Visitor: {org_label or domain_guess}",
                    "detail": f"Visited {payload.page_path} (Domain: {domain_guess or 'unknown'}, Country: {country or 'N/A'})",
                },
            )

    return {"status": "recorded", "company": org_label, "domain": domain_guess}


@router.get("/visitors")
async def list_workspace_visitors(auth: AuthContext = Depends(get_current_auth)):
    async with get_db_connection(auth.workspace_id) as conn:
        rows = await conn.fetch(
            """
            SELECT id, company_name, domain, page_path, referrer, country, created_at
            FROM visitor_signals
            WHERE workspace_id = $1::uuid
            ORDER BY created_at DESC
            LIMIT 100
            """,
            auth.workspace_id,
        )
    return {
        "visitors": [
            {
                "id": str(r["id"]),
                "company_name": r["company_name"],
                "domain": r["domain"],
                "page_path": r["page_path"],
                "referrer": r["referrer"],
                "country": r["country"],
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]
    }
