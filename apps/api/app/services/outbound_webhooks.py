from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List

import httpx


def format_webhook_payload(hook_type: str, event_name: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Formats workspace event payloads natively for Slack, Discord, Telegram, or Custom JSON."""
    ht = (hook_type or "custom").strip().lower()
    title = data.get("title") or event_name
    detail = data.get("detail") or ""

    if ht == "slack":
        return {
            "text": f"*{title}*\n{detail}",
            "blocks": [
                {"type": "section", "text": {"type": "mrkdwn", "text": f"*[SignalSDR] {title}*\n{detail}"}},
            ],
        }
    if ht == "discord":
        return {
            "content": f"**[SignalSDR] {title}**\n{detail}",
            "embeds": [
                {
                    "title": title[:240],
                    "description": detail[:1800],
                    "color": 4926463,
                }
            ],
        }
    if ht == "telegram":
        return {
            "text": f"[SignalSDR] {title}\n{detail}",
        }
    return {
        "event": event_name,
        "source": "signalsdr",
        "data": data,
    }


async def dispatch_workspace_webhooks(
    webhooks: List[Dict[str, Any]],
    event_name: str,
    data: Dict[str, Any],
) -> int:
    """Delivers workspace event alerts asynchronously without blocking core request/worker flow."""
    if not webhooks:
        return 0
    targets = []
    for wh in webhooks:
        if not isinstance(wh, dict) or not wh.get("enabled", True):
            continue
        url = str(wh.get("url") or "").strip()
        if not url.startswith(("http://", "https://")):
            continue
        events = wh.get("events") or []
        if events and event_name not in events and "*" not in events:
            continue
        targets.append((str(wh.get("type") or "custom"), url))

    if not targets:
        return 0

    sent = 0
    async with httpx.AsyncClient(timeout=5.0) as client:
        async def _post(ht: str, u: str) -> bool:
            try:
                body = format_webhook_payload(ht, event_name, data)
                resp = await client.post(u, json=body, headers={"Content-Type": "application/json"})
                return resp.status_code < 400
            except Exception:
                return False

        results = await asyncio.gather(*[_post(ht, u) for ht, u in targets])
        sent = sum(1 for r in results if r)
    return sent
