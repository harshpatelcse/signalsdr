"""
Official SignalSDR MCP Server (Model Context Protocol over stdio JSON-RPC 2.0).

Lets Claude Desktop, Claude Code, Cursor, and Antigravity run zero-cost B2B
DNS checks, cold email QA grading, email permutation, Signal Radar audits,
and authenticated workspace campaign/lead actions directly from an AI IDE.

Usage:
  python -m app.mcp_server
Optional env vars for workspace actions:
  SIGNALSDR_API_BASE=https://signalsdr-api.onrender.com
  SIGNALSDR_API_TOKEN=<jwt_token>
"""
from __future__ import annotations

import asyncio
import json
import os
import sys
from typing import Any, Dict, List

import httpx

from app.services.copy_qa import grade_cold_email
from app.services.dns_checker import check_domain_dns_health
from app.services.signals import run_company_signal_radar
from app.services.verifier import (
    fingerprint_mx_provider,
    generate_email_permutations,
    lookup_mx_hosts,
    verify_email_address,
)

TOOLS: List[Dict[str, Any]] = [
    {
        "name": "signalsdr_check_dns",
        "description": "Audit SPF (with 10-lookup check), DKIM, DMARC, BIMI, MTA-STS, TLS-RPT, DNSBL & generate DNS fix records.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "domain": {"type": "string", "description": "Sending domain or subdomain, e.g. tryacme.com"},
                "dkim_selector": {"type": "string", "description": "Optional DKIM selector (default, google, selector1, zoho)"},
            },
            "required": ["domain"],
        },
    },
    {
        "name": "signalsdr_grade_email",
        "description": "Grade a cold email subject and body for readability, spam triggers, AI-slop clichés, and mobile preview.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "subject": {"type": "string"},
                "body_text": {"type": "string"},
                "target_domain": {"type": "string"},
            },
            "required": ["subject", "body_text"],
        },
    },
    {
        "name": "signalsdr_signal_radar",
        "description": "Probe zero-key buying signals (Greenhouse/Ashby/Lever jobs, RDAP age, crt.sh, GLEIF, AEO audit) with citations.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "domain": {"type": "string"},
                "company_name": {"type": "string"},
            },
            "required": ["domain"],
        },
    },
    {
        "name": "signalsdr_permute_email",
        "description": "Generate ranked corporate email permutations and run MX + Port-443 Gravatar/OpenPGP/GitHub confidence checks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "first_name": {"type": "string"},
                "last_name": {"type": "string"},
                "domain": {"type": "string"},
            },
            "required": ["first_name", "domain"],
        },
    },
    {
        "name": "signalsdr_list_campaigns",
        "description": "List campaigns in your authenticated SignalSDR workspace (requires SIGNALSDR_API_TOKEN).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "signalsdr_list_replies",
        "description": "Fetch classified prospect replies (INTERESTED, MEETING_REQUEST, REFERRAL, OOO) from SignalSDR.",
        "inputSchema": {"type": "object", "properties": {}},
    },
]


async def handle_tool_call(name: str, args: Dict[str, Any]) -> Any:
    if name == "signalsdr_check_dns":
        return await check_domain_dns_health(args["domain"], dkim_selector=args.get("dkim_selector"))

    if name == "signalsdr_grade_email":
        return grade_cold_email(args.get("subject", ""), args.get("body_text", ""), args.get("target_domain", ""))

    if name == "signalsdr_signal_radar":
        return await run_company_signal_radar(args["domain"], company_name=args.get("company_name", ""))

    if name == "signalsdr_permute_email":
        dom = args["domain"].strip().lower()
        perms = generate_email_permutations(args["first_name"], args.get("last_name", ""), dom)
        mx = await lookup_mx_hosts(dom)
        provider = fingerprint_mx_provider(mx)
        top_checked = []
        if mx and perms:
            checks = await asyncio.gather(
                *[verify_email_address(p["email"], perform_smtp_probe=False, check_public_identity=True) for p in perms[:3]]
            )
            top_checked = checks
        return {"domain": dom, "mx_provider": provider, "permutations": perms, "top_verified": top_checked}

    if name in ("signalsdr_list_campaigns", "signalsdr_list_replies"):
        token = os.getenv("SIGNALSDR_API_TOKEN", "").strip()
        base = os.getenv("SIGNALSDR_API_BASE", "https://signalsdr-api.onrender.com").rstrip("/")
        if not token:
            return {"error": "Set SIGNALSDR_API_TOKEN environment variable to access workspace endpoints."}
        path = "/api/v1/campaigns" if name == "signalsdr_list_campaigns" else "/api/v1/replies"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{base}{path}", headers={"Authorization": f"Bearer {token}"})
            return resp.json()

    raise ValueError(f"Unknown tool: {name}")


async def _serve_stdio() -> None:
    loop = asyncio.get_running_loop()
    reader = asyncio.StreamReader()
    protocol = asyncio.StreamReaderProtocol(reader)
    await loop.connect_read_pipe(lambda: protocol, sys.stdin)

    while True:
        raw = await reader.readline()
        if not raw:
            break
        line = raw.decode("utf-8", errors="replace").strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            continue

        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params") or {}

        if method == "initialize":
            res = {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "signalsdr-mcp", "version": "2.0.0"},
            }
        elif method == "notifications/initialized":
            continue
        elif method == "tools/list":
            res = {"tools": TOOLS}
        elif method == "tools/call":
            try:
                out = await handle_tool_call(params.get("name", ""), params.get("arguments") or {})
                res = {"content": [{"type": "text", "text": json.dumps(out, indent=2)}]}
            except Exception as exc:
                res = {"isError": True, "content": [{"type": "text", "text": str(exc)}]}
        else:
            if req_id is None:
                continue
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": "Method not found"}}) + "\n")
            sys.stdout.flush()
            continue

        if req_id is not None:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": req_id, "result": res}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    asyncio.run(_serve_stdio())
