from __future__ import annotations

import httpx
import pytest

from app.main import app
from app.workers import q_enrichment, q_llm_batch, q_mail_io, q_realtime


def test_api_contract_routes_registered():
    paths = set(app.openapi()["paths"].keys())
    required_paths = [
        "/ping",
        "/health",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/me",
        "/api/v1/auth/profile",
        "/api/v1/auth/change-password",
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
        "/api/v1/context/ingest",
        "/api/v1/context/{profile_id}/answer",
        "/api/v1/context/{profile_id}/icp",
        "/api/v1/campaigns/{campaign_id}/leads/discover",
        "/api/v1/campaigns/{campaign_id}/leads/import-csv",
        "/api/v1/campaigns/{campaign_id}/generate-drafts",
        "/api/v1/campaigns/{campaign_id}/launch",
        "/api/v1/campaigns/{campaign_id}/metrics",
        "/api/v1/campaigns/{campaign_id}/process-queue",
        "/api/v1/campaigns/{campaign_id}/autopilot",
        "/api/v1/campaigns/{campaign_id}/optimize-prompt",
        "/api/v1/inboxes/connect",
        "/api/v1/inboxes/public/dns-check",
        "/api/v1/inboxes/oauth/google/status",
        "/api/v1/inboxes/oauth/google/start",
        "/api/v1/inboxes/oauth/google/callback",
        "/api/v1/inboxes/oauth/microsoft/status",
        "/api/v1/inboxes/oauth/microsoft/start",
        "/api/v1/inboxes/oauth/microsoft/callback",
        "/api/v1/inboxes/{inbox_id}/test-send",
        "/api/v1/campaigns/{campaign_id}/preflight",
        "/api/v1/replies",
        "/api/v1/replies/{reply_id}/ai-draft",
        "/api/v1/replies/{reply_id}/send",
        "/api/v1/unsubscribe/{token}",
        "/api/v1/webhooks/email-events",
        "/api/v1/webhooks/calcom",
        "/api/v1/settings/byok",
        "/api/v1/settings/webhooks",
        "/api/v1/settings/webhooks/test",
        "/api/v1/settings/suppression",
        "/api/v1/tools/email-grader",
        "/api/v1/tools/permutator",
        "/api/v1/tools/signal-radar",
        "/api/v1/tools/visitor-pixel",
        "/api/v1/tools/visitors",
    ]
    for path in required_paths:
        assert path in paths, f"Missing API route: {path}"


def test_all_four_isolated_worker_queues_configured():
    assert q_realtime.WorkerSettings.queue_name == "q_realtime"
    assert q_enrichment.WorkerSettings.queue_name == "q_enrichment"
    assert q_llm_batch.WorkerSettings.queue_name == "q_llm_batch"
    assert q_mail_io.WorkerSettings.queue_name == "q_mail_io"
    assert len(q_mail_io.WorkerSettings.cron_jobs) == 2


@pytest.mark.asyncio
async def test_ping_keepalive_endpoint():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/ping")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "pong": True}
