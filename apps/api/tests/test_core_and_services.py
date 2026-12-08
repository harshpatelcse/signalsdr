from __future__ import annotations

import io
import os
from datetime import datetime, timezone
from unittest.mock import patch

import httpx
import pytest
from docx import Document

os.environ.setdefault("APP_SECRET_KEY", "test_secret_key_for_unit_tests_32bytes")
os.environ.setdefault("CREDENTIAL_ENCRYPTION_KEY", "test_aes_key_for_unit_tests_32bytes")
os.environ.setdefault("GEMINI_API_KEY", "fake_gemini_key")
os.environ.setdefault("GROQ_API_KEY", "fake_groq_key")

from app.core.crypto import CredentialVault, mask_secret
from app.core.security import create_unsubscribe_token, decode_unsubscribe_token, hash_password, verify_password
from app.services.dns_checker import check_domain_dns_health
from app.services.lead_discovery import parse_csv_leads
from app.services.llm_router import complete_json, complete_text, detect_spam_triggers
from app.services.mailer import classify_incoming_message, extract_bounced_recipient
from app.services.scraper import parse_uploaded_document
from app.services.verifier import verify_email_address
from app.workers.shared import compute_next_window_time


def test_aes256_gcm_vault_roundtrip():
    vault = CredentialVault("my_super_secret_key_material")
    payload = {"smtp_pass": "p@ssw0rd!", "gemini_api_key": "AIzaSyTest12345"}
    encrypted = vault.encrypt_dict(payload)
    assert encrypted.startswith("v1:")
    assert "p@ssw0rd!" not in encrypted
    decrypted = vault.decrypt_dict(encrypted)
    assert decrypted == payload
    assert mask_secret("AIzaSyTest12345") == "AIza...2345"


def test_password_and_unsubscribe_token():
    pw_hash = hash_password("StrongPass123!")
    assert verify_password("StrongPass123!", pw_hash)
    assert not verify_password("WrongPass", pw_hash)

    tok = create_unsubscribe_token("ws-1", "camp-1", "lead-1", "alex@acme.com")
    claims = decode_unsubscribe_token(tok)
    assert claims["workspace_id"] == "ws-1"
    assert claims["lead_id"] == "lead-1"
    assert claims["email"] == "alex@acme.com"


def test_csv_auto_column_mapping_and_dedup():
    csv_data = (
        "Email Address,First Name,Last Name,Title,Company,Website\n"
        "alex@acme.io,Alex,Chen,VP Sales,Acme Corp,https://acme.io\n"
        "alex@acme.io,Alex,Chen,VP Sales,Acme Corp,https://acme.io\n"
        "sara@beta.co,Sara,Lee,Founder,Beta Inc,\n"
    ).encode("utf-8")
    parsed = parse_csv_leads(csv_data)
    assert len(parsed["leads"]) == 2
    assert parsed["leads"][0]["email"] == "alex@acme.io"
    assert parsed["leads"][1]["company_website"] == "https://beta.co"


def test_reply_ooo_bounce_unsubscribe_classification():
    assert (
        classify_incoming_message(
            "mailer-daemon@googlemail.com",
            "Delivery Status Notification (Failure)",
            "550 5.1.1 The email account <bad@example.com> does not exist.",
            {},
        )
        == "BOUNCE"
    )
    assert (
        extract_bounced_recipient("Final-Recipient: rfc822; bounced.user@acme.com\nAction: failed")
        == "bounced.user@acme.com"
    )
    assert (
        classify_incoming_message(
            "vp@prospect.com",
            "Automatic reply: Out of Office",
            "I am currently out of office until Monday.",
            {"auto-submitted": "auto-replied"},
        )
        == "OOO"
    )
    assert (
        classify_incoming_message(
            "vp@prospect.com",
            "Re: quick question",
            "STOP",
            {},
        )
        == "UNSUBSCRIBE"
    )
    assert (
        classify_incoming_message(
            "vp@prospect.com",
            "Re: quick question",
            "Sounds interesting, send me a calendar link for Thursday afternoon.",
            {},
        )
        == "REPLY"
    )


def test_spam_word_guard_and_schedule_window():
    warnings = detect_spam_triggers("Act now for a 100% free guaranteed winner!")
    assert "act now" in warnings
    assert "guaranteed" in warnings

    saturday = datetime(2026, 12, 5, 11, 0, 0, tzinfo=timezone.utc)  # Saturday
    projected = compute_next_window_time(
        saturday,
        {"days": [1, 2, 3, 4, 5], "start_hour": 9, "end_hour": 17, "tz": "UTC"},
        jitter_min_s=0,
        jitter_max_s=0,
    )
    assert projected.isoweekday() == 1  # Shifted to Monday
    assert 9 <= projected.hour < 17


@pytest.mark.asyncio
async def test_email_verifier_blocks_syntax_and_disposable():
    bad_syntax = await verify_email_address("not-an-email", perform_smtp_probe=False)
    assert bad_syntax["status"] == "INVALID"

    disposable = await verify_email_address("test@mailinator.com", perform_smtp_probe=False)
    assert disposable["status"] == "INVALID"
    assert "Disposable" in disposable["reason"]


@pytest.mark.asyncio
async def test_llm_circuit_breaker_falls_back_on_429(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("OPENROUTER_API_KEY", "fake_openrouter_key")
    get_settings.cache_clear()

    class Fake429(Exception):
        status_code = 429

    calls = []

    async def fake_openrouter(candidate, messages, temperature, max_tokens):
        calls.append(candidate.model)
        if candidate.model == "openrouter/openrouter/free":
            raise Fake429("429 Too Many Requests")
        return "Fallback OpenRouter Gemma succeeded"

    with patch("app.services.llm_router._call_openrouter_direct", side_effect=fake_openrouter):
        res = await complete_text(
            messages=[{"role": "user", "content": "Hello"}],
            respect_token_bucket=False,
        )
    assert res["provider_id"] == "openrouter_gemma_26b"
    assert res["content"] == "Fallback OpenRouter Gemma succeeded"
    assert len(calls) == 2
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_complete_json_falls_back_on_empty_or_invalid_json(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("OPENROUTER_API_KEY", "fake_openrouter_key")
    get_settings.cache_clear()

    responses = iter(["", "not valid json at all", '{"ok": true, "items": [1]}'])

    async def fake_openrouter(candidate, messages, temperature, max_tokens):
        val = next(responses)
        if not val:
            raise ValueError("empty content")
        return val

    with patch("app.services.llm_router._call_openrouter_direct", side_effect=fake_openrouter):
        res = await complete_json("sys", "usr")
    assert res["data"] == {"ok": True, "items": [1]}
    assert res["provider_id"] == "openrouter_gemma_31b"
    get_settings.cache_clear()


def test_parse_uploaded_pdf_docx_and_markdown():
    # TXT / MD
    assert parse_uploaded_document("pitch.md", b"# Hello World\nB2B SaaS") == "# Hello World\nB2B SaaS"

    # DOCX
    doc = Document()
    doc.add_heading("Product Overview", level=1)
    doc.add_paragraph("Automated B2B outbound pipeline.")
    docx_buf = io.BytesIO()
    doc.save(docx_buf)
    parsed_docx = parse_uploaded_document("deck.docx", docx_buf.getvalue())
    assert "Product Overview" in parsed_docx
    assert "Automated B2B outbound pipeline." in parsed_docx

    # PDF (minimal valid PDF with text stream, zero external fixture dependency)
    minimal_pdf = (
        b"%PDF-1.4\n"
        b"1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
        b"2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n"
        b"3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>endobj\n"
        b"4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n"
        b"5 0 obj<</Length 58>>stream\nBT /F1 12 Tf 72 720 Td (SignalSDR Enterprise Pitch) Tj ET\nendstream\nendobj\n"
        b"xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000229 00000 n \n0000000297 00000 n \n"
        b"trailer<</Size 6/Root 1 0 R>>\nstartxref\n403\n%%EOF"
    )
    parsed_pdf = parse_uploaded_document("pitch.pdf", minimal_pdf)
    assert "SignalSDR Enterprise Pitch" in parsed_pdf


@pytest.mark.asyncio
async def test_dns_checker_evaluates_spf_dkim_dmarc():
    async def fake_query_txt(name: str, resolver):
        if name == "tryacme.com":
            return ["v=spf1 include:_spf.zoho.com -all"]
        if name == "_dmarc.tryacme.com":
            return ["v=DMARC1; p=quarantine; rua=mailto:dmarc@tryacme.com"]
        if name == "zoho._domainkey.tryacme.com":
            return ["v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A"]
        return []

    with patch("app.services.dns_checker._query_txt", side_effect=fake_query_txt):
        report = await check_domain_dns_health("tryacme.com", dkim_selector="zoho")
    assert report["spf"] == "PASS"
    assert report["dkim"] == "PASS"
    assert report["dmarc"] == "PASS"
    assert report["overall"] == "PASS"


@pytest.mark.asyncio
async def test_complete_json_repairs_malformed_llm_output(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test-key")
    from app.core.config import get_settings

    get_settings.cache_clear()

    malformed = """Here is the JSON you requested:
```json
{
  "company": "Acme "Cloud" Inc",
  "questions": ["Who is your buyer?", "What pain do you solve?",],
}
```"""

    async def fake_openrouter(candidate, messages, temperature, max_tokens):
        return malformed

    with patch("app.services.llm_router._call_openrouter_direct", side_effect=fake_openrouter):
        res = await complete_json("sys", "usr")
    assert res["data"]["questions"][0] == "Who is your buyer?"
    assert len(res["data"]["questions"]) == 2
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_scrape_domain_contacts_filters_placeholder_and_third_party_emails():
    from app.services.lead_discovery import _scrape_domain_contacts

    class DummyResp:
        status_code = 200
        text = (
            "Contact name@example.com or ops@riverline.example or sentry@sentry.io "
            "or reach our team at growth@lithic.com!"
        )

    class DummyClient:
        async def get(self, url, headers=None):
            return DummyResp()

    with patch("app.services.lead_discovery.lookup_mx_hosts", return_value=["aspmx.l.google.com"]):
        leads = await _scrape_domain_contacts(
            "lithic.com",
            {"company_name": "Lithic", "from_ai": True, "match_reason": "API card issuer needing SOC2"},
            default_title="VP Engineering",
            client=DummyClient(),
        )
    assert len(leads) == 1
    assert leads[0]["email"] == "growth@lithic.com"
    assert leads[0]["match_reason"] == "API card issuer needing SOC2"

    # Seed domain fallback when static HTML hides email addresses
    class BlankResp:
        status_code = 200
        text = "<html><body>Welcome to SkillBun Career Roadmaps</body></html>"

    class BlankClient:
        async def get(self, url, headers=None):
            return BlankResp()

    with patch("app.services.lead_discovery.lookup_mx_hosts", return_value=["mx.zoho.in"]):
        seed_leads = await _scrape_domain_contacts(
            "skillbun.tech",
            {"company_name": "Skillbun", "from_ai": False, "from_seed": True, "match_reason": "Seed target"},
            default_title="Founder",
            client=BlankClient(),
        )
    assert len(seed_leads) == 1
    assert seed_leads[0]["email"] == "hello@skillbun.tech"


@pytest.mark.asyncio
async def test_google_oauth_state_and_gmail_api_send_mock():
    from app.core.security import create_oauth_state_token, decode_oauth_state_token
    from app.services.mailer import send_gmail_api_email

    st = create_oauth_state_token("ws-123", "https://signalsdr.vercel.app", "https://signalsdr-api.onrender.com/callback")
    claims = decode_oauth_state_token(st)
    assert claims["workspace_id"] == "ws-123"
    assert claims["frontend_url"] == "https://signalsdr.vercel.app"

    class DummyResp:
        status_code = 200
        text = "{}"

    posted = {}

    class DummyAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None):
            posted["url"] = url
            posted["headers"] = headers
            posted["json"] = json
            return DummyResp()

    with patch("app.services.mailer.httpx.AsyncClient", DummyAsyncClient):
        msg_id, _ = await send_gmail_api_email(
            creds={"auth_type": "oauth2_google", "access_token": "tok-123", "expires_at": 9999999999, "refresh_token": "ref"},
            client_id="cid",
            client_secret="csec",
            from_email="harshemailconfirm@gmail.com",
            sender_name="Harsh",
            to_email="hello@skillbun.tech",
            subject="Hello SkillBun",
            body_text="Quick note on SkillBun.",
            unsubscribe_url="https://signalsdr.vercel.app/unsubscribe/test",
        )
    assert msg_id.endswith("@gmail.com>")
    assert "gmail.googleapis.com" in posted["url"]
    assert "raw" in posted["json"]


@pytest.mark.asyncio
async def test_verify_smtp_only_relay_skips_imap():
    from app.services.mailer import verify_smtp_imap_login

    class DummySMTP:
        def __init__(self, *args, **kwargs):
            pass

        async def connect(self):
            pass

        async def starttls(self):
            pass

        async def login(self, user, pw):
            assert user == "8a12b3@smtp-brevo.com"
            assert pw == "xsmtpsib-key"

        async def quit(self):
            pass

    with patch("app.services.mailer.aiosmtplib.SMTP", DummySMTP):
        ok, msg = await verify_smtp_imap_login(
            smtp_host="smtp-relay.brevo.com",
            smtp_port=587,
            imap_host="smtp-only",
            imap_port=993,
            username="8a12b3@smtp-brevo.com",
            password="xsmtpsib-key",
        )
    assert ok is True
    assert "send-only relay" in msg


def test_scraper_detects_buying_signals_and_tech_stack():
    from app.services.scraper import _html_to_clean_markdown

    html = """
    <html>
      <head><title>AcmeFlow</title><script src="https://js.stripe.com/v3/"></script></head>
      <body>
        <h1>Automate billing workflows</h1>
        <a href="/careers">We are hiring engineers</a>
        <a href="/demo">Book a Demo</a>
        <script src="https://us.i.posthog.com/static/array.js"></script>
      </body>
    </html>
    """
    md, meta = _html_to_clean_markdown(html, base_url="https://acmeflow.io")
    assert "Automate billing workflows" in md
    assert "Stripe" in meta["tech_stack"]
    assert "PostHog" in meta["tech_stack"]
    assert "Actively hiring" in meta["signals_summary"]
    assert "Demo-led sales motion" in meta["signals_summary"]


@pytest.mark.asyncio
async def test_generate_personalized_sequence_handles_string_enrichment(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test-key")
    from app.core.config import get_settings
    from app.services.llm_router import generate_personalized_sequence_for_lead

    get_settings.cache_clear()

    async def fake_openrouter(candidate, messages, temperature, max_tokens):
        return '{"emails": [{"step_number": 1, "subject": "soc2 workflow", "body_text": "Hi Maya, saw Lithic automates card issuing."}]}'

    with patch("app.services.llm_router._call_openrouter_direct", side_effect=fake_openrouter):
        res = await generate_personalized_sequence_for_lead(
            icp_blueprint={"value_proposition": "Automated SOC2 compliance", "desired_cta": "Open to a quick look?"},
            business_summary={"product_summary": "ShieldFlow"},
            lead={
                "first_name": "Maya",
                "company_name": "Lithic",
                "job_title": "VP Engineering",
                "enrichment_data": '{"company_summary": "Card issuing APIs"}',
            },
            custom_prompt_template="Hi {{first_name}} at {{company_name}} ({{company_summary}})",
            system_prompt_template="",
            sequence_steps=[{"step_order": 1, "delay_days": 0, "prompt_instruction": "Init", "reply_in_thread": False}],
        )
    assert len(res["emails"]) == 1
    assert res["emails"][0]["subject"] == "soc2 workflow"
    get_settings.cache_clear()


def test_password_reset_token_single_use_and_webhook_token():
    from app.core.security import (
        create_password_reset_token,
        create_webhook_token,
        decode_password_reset_token,
        decode_webhook_token,
        password_fingerprint,
    )

    h1 = hash_password("InitialSecret123!")
    fp1 = password_fingerprint(h1)
    tok = create_password_reset_token("user-1", "harsh@example.com", fp1)
    claims = decode_password_reset_token(tok)
    assert claims["sub"] == "user-1"
    assert claims["pw_fp"] == fp1

    h2 = hash_password("UpdatedSecret456!")
    assert password_fingerprint(h2) != fp1

    wh_tok = create_webhook_token("ws-42")
    wh_claims = decode_webhook_token(wh_tok)
    assert wh_claims["workspace_id"] == "ws-42"


@pytest.mark.asyncio
async def test_rate_limiter_enforces_limit_and_window():
    from app.core.rate_limit import check_rate_limit, match_rate_limit_rule

    assert match_rate_limit_rule("POST", "/api/v1/auth/login") is not None
    assert match_rate_limit_rule("GET", "/health") is None

    scope = f"unit_test_{int(datetime.now(timezone.utc).timestamp())}"
    ok1, rem1, _ = await check_rate_limit(scope, "127.0.0.1", limit=2, window_seconds=60)
    ok2, rem2, _ = await check_rate_limit(scope, "127.0.0.1", limit=2, window_seconds=60)
    ok3, rem3, retry3 = await check_rate_limit(scope, "127.0.0.1", limit=2, window_seconds=60)
    assert ok1 is True and rem1 == 1
    assert ok2 is True and rem2 == 0
    assert ok3 is False and rem3 == 0 and retry3 >= 1


def test_parse_email_event_payload_brevo_and_resend():
    from app.routers.webhooks import parse_email_event_payload

    brevo_payload = [
        {"event": "hard_bounce", "email": "Dead@Acme.com", "reason": "550 User unknown"},
        {"event": "delivered", "email": "ok@acme.com"},
        {"event": "spam", "email": "Complaint@Beta.io"},
    ]
    parsed = parse_email_event_payload(brevo_payload)
    assert len(parsed) == 2
    assert parsed[0][0] == "dead@acme.com" and parsed[0][1] == "BOUNCE"
    assert parsed[1][0] == "complaint@beta.io" and parsed[1][1] == "UNSUBSCRIBE"

    resend_payload = {"type": "email.bounced", "data": {"to": ["bad@gamma.dev"]}}
    parsed_resend = parse_email_event_payload(resend_payload)
    assert parsed_resend == [("bad@gamma.dev", "BOUNCE", "Provider bounce webhook (email.bounced)")]


def test_copy_qa_spintax_liquid_and_readability_grader():
    from app.services.copy_qa import grade_cold_email, render_liquid_conditionals, render_spintax, validate_spintax

    ok, err = validate_spintax("{Hi|Hey} {{first_name}}")
    assert ok is True and err is None
    bad_ok, _ = validate_spintax("{Hi|Hey {{first_name}}")
    assert bad_ok is False

    rendered = render_spintax("{Hi|Hey} {{first_name}}, {quick note|short question}", seed="abc")
    assert rendered in (
        "Hi {{first_name}}, quick note",
        "Hi {{first_name}}, short question",
        "Hey {{first_name}}, quick note",
        "Hey {{first_name}}, short question",
    )

    liq = render_liquid_conditionals(
        "{% if hiring_signal %}Saw {{hiring_signal}}.{% else %}Quick note.{% endif %}",
        {"hiring_signal": "3 SDR roles"},
    )
    assert liq == "Saw {{hiring_signal}}."

    clean_res = grade_cold_email(
        "SOC2 prep at Acme",
        "Hi Maya, noticed Acme is hiring a Founding Security Lead. Teams at that stage usually spend 40 hours gathering audit evidence manually. Worth sharing how we cut that to 2 days?",
        target_domain="acme.io",
    )
    assert clean_res["qa_score"] >= 85
    assert clean_res["grade"] in ("A+", "A")

    slop_res = grade_cold_email(
        "URGENT: 100% FREE GUARANTEED REVOLUTIONARY SYNERGY FOR YOUR BUSINESS TODAY!!!",
        "Hope this email finds you well! Let us delve into a game-changer to unlock your potential {{first_name}}!",
    )
    assert slop_res["qa_score"] < 50
    assert slop_res["spam_triggers"]
    assert slop_res["slop_phrases"]
    assert "{{first_name}}" in slop_res["unresolved_vars"]


def test_verifier_role_mx_fingerprint_and_permutator():
    from app.services.verifier import classify_email_role, fingerprint_mx_provider, generate_email_permutations

    assert classify_email_role("sales@acme.io") == {"is_role": True, "department": "Sales"}
    assert classify_email_role("maya.patel@acme.io") == {"is_role": False, "department": None}

    mx_g = fingerprint_mx_provider(["aspmx.l.google.com", "alt1.aspmx.l.google.com"])
    assert mx_g["provider"] == "Google Workspace"
    mx_sec = fingerprint_mx_provider(["us-smtp-inbound-1.mimecast.com"])
    assert mx_sec["has_secure_gateway"] is True
    assert mx_sec["gateway"] == "Mimecast"

    perms = generate_email_permutations("Maya", "Patel", "acme.io", known_domain_emails=["alex.chen@acme.io"])
    assert perms[0]["email"] == "maya.patel@acme.io"
    assert perms[0]["pattern_matched_from_domain"] == "true"


def test_reply_intent_ooo_return_date_and_calcom_webhook():
    from app.routers.webhooks import parse_calcom_booking_payload
    from app.services.mailer import classify_reply_intent, extract_ooo_return_date

    ref = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    dt = extract_ooo_return_date("I am out of office returning Dec 15, 2026 with limited access.", now_utc=ref)
    assert dt is not None and dt.month == 12 and dt.day == 15

    intent_int = classify_reply_intent("REPLY", "Re: quick question", "Sounds interesting! Can we book a 15 min call Thursday?")
    assert intent_int["intent_label"] in ("MEETING_REQUEST", "INTERESTED")

    intent_ref = classify_reply_intent("REPLY", "Re: quick question", "Please reach out to alex@acme.io, she handles RevOps.")
    assert intent_ref["intent_label"] == "REFERRAL"
    assert intent_ref["referral_email"] == "alex@acme.io"

    ev, email_l, start_t = parse_calcom_booking_payload({
        "triggerEvent": "BOOKING_CREATED",
        "payload": {"startTime": "2026-12-10T15:00:00Z", "attendees": [{"email": "Maya@Acme.io"}]},
    })
    assert ev == "BOOKING_CREATED" and email_l == "maya@acme.io" and start_t.startswith("2026-12-10")


@pytest.mark.asyncio
async def test_public_email_grader_and_mcp_tool():
    from app.main import app
    from app.mcp_server import TOOLS, handle_tool_call

    assert len(TOOLS) >= 6
    mcp_res = await handle_tool_call("signalsdr_grade_email", {"subject": "Quick note", "body_text": "Hi Maya, worth a 10 min chat on SOC2?"})
    assert "qa_score" in mcp_res

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.post(
            "/api/v1/tools/email-grader",
            json={"subject": "Quick SOC2 note", "body_text": "Hi Maya, noticed Acme is hiring security roles. Worth sharing a 2-min demo?"},
        )
    assert resp.status_code == 200
    assert resp.json()["qa_score"] >= 80


def test_timezone_inference_and_icp_fit_scorer():
    from app.services.scraper import infer_timezone_from_domain_and_text
    from app.services.signals import compute_icp_fit_score

    assert infer_timezone_from_domain_and_text("acme.co.uk", "") == "Europe/London"
    assert infer_timezone_from_domain_and_text("acme.io", "Headquartered in San Francisco, California") == "America/Los_Angeles"

    fit = compute_icp_fit_score(
        {"search_keywords": ["fintech", "compliance"], "target_industries": ["SaaS"]},
        {"company_name": "Acme Fintech", "match_reason": "Needs compliance automation"},
        {"tech_stack": ["Stripe", "Vanta"], "ats": {"total_jobs": 4, "notable_roles": ["SOC2 Lead"]}},
        verification_confidence=95,
    )
    assert fit >= 80


def test_llm_timeout_triggers_retryable_circuit_and_autopilot_async_schema():
    import asyncio
    from app.routers.campaigns import AutopilotCampaignRequest
    from app.services.llm_router import _is_retryable_provider_error
    from app.workers import q_llm_batch

    assert _is_retryable_provider_error(httpx.ReadTimeout("")) is True
    assert _is_retryable_provider_error(asyncio.TimeoutError()) is True
    req400 = httpx.Request("POST", "https://openrouter.ai/api/v1/chat/completions")
    resp400 = httpx.Response(400, request=req400)
    assert _is_retryable_provider_error(httpx.HTTPStatusError("400", request=req400, response=resp400)) is True
    assert hasattr(q_llm_batch, "json")

    req = AutopilotCampaignRequest(seed_domains=["acme.io"], lead_limit=5, auto_launch=True, async_mode=True)
    assert req.async_mode is True


@pytest.mark.asyncio
async def test_execute_autopilot_pipeline_updates_job_stages():
    from app.core.security import AuthContext
    from app.routers.campaigns import AutopilotCampaignRequest, _execute_autopilot_pipeline

    stages = []

    async def fake_update_job_status(job_id, status, processed_items=None, total_items=None, result_meta=None, error_message=None):
        stages.append((status, processed_items, (result_meta or {}).get("stage")))

    async def fake_discover(**kwargs):
        return {"inserted": 3, "discovered": 3}

    async def fake_drafts(**kwargs):
        return {"drafts_count": 6}

    auth = AuthContext(user_id="u-1", workspace_id="ws-1", email="test@acme.io")
    payload = AutopilotCampaignRequest(seed_domains=["acme.io"], lead_limit=5, auto_launch=True, async_mode=True)

    with (
        patch("app.routers.campaigns.update_job_status", side_effect=fake_update_job_status),
        patch("app.routers.campaigns.discover_campaign_leads", side_effect=fake_discover),
        patch("app.routers.campaigns.generate_campaign_drafts", side_effect=fake_drafts),
    ):
        res = await _execute_autopilot_pipeline(
            campaign_id="camp-1",
            campaign_name="Acme Autopilot",
            lead_count=0,
            draft_count=0,
            active_inboxes=0,
            payload=payload,
            auth=auth,
            job_id="job-1",
        )

    assert res["drafts_generated"] == 6
    assert res["needs_inbox"] is True
    assert stages == [
        ("RUNNING", 0, "leads"),
        ("RUNNING", 1, "drafts"),
        ("RUNNING", 2, "launch"),
        ("COMPLETED", 3, "completed"),
    ]


@pytest.mark.asyncio
async def test_b2c_student_audience_pivot_excludes_edtech_competitors_and_directory_hello_fallback():
    from app.services.lead_discovery import (
        _open_source_web_discovery,
        _scrape_domain_contacts,
        detect_audience_scope,
        extract_own_domains,
        is_excluded_target_domain,
    )

    icp = {
        "target_industries": ["Computer Science Education"],
        "buyer_personas": ["CS Students", "College Undergraduates"],
        "geographies": ["Worldwide"],
        "excluded_competitor_keywords": ["online course marketplace", "MOOC"],
    }
    bs = {
        "company_name": "SkillBun",
        "product_summary": "AI coding roadmaps, quizzes, and tutorials for CS students.",
        "website": "https://skillbun.tech",
    }

    mode, notice = detect_audience_scope(icp, bs)
    assert mode == "B2B2C_PARTNERS"
    assert "does not scrape personal" in notice

    own = extract_own_domains(bs, ["https://skillbun.tech"])
    assert "skillbun.tech" in own
    assert is_excluded_target_domain("skillbun.tech", "SkillBun", "", own, icp, bs, mode) is True
    assert is_excluded_target_domain("codecademy.com", "Codecademy", "", own, icp, bs, mode) is True
    assert is_excluded_target_domain("coursera.org", "Coursera", "", own, icp, bs, mode) is True
    assert is_excluded_target_domain("khanacademy.org", "Khan Academy", "", own, icp, bs, mode) is True
    assert is_excluded_target_domain("hackmit.org", "HackMIT", "Student hackathon organization", own, icp, bs, mode) is False

    # Directory hits (from_ai=False) without published email must NOT invent hello@domain
    class BlankResp:
        status_code = 200
        text = "<html><body><h1>Welcome</h1></body></html>"

    class BlankClient:
        async def get(self, url, headers=None):
            return BlankResp()

    with patch("app.services.lead_discovery.lookup_mx_hosts", return_value=["aspmx.l.google.com"]):
        dir_leads = await _scrape_domain_contacts(
            "coursera.org",
            {"company_name": "Coursera", "from_ai": False, "from_directory": True},
            default_title="Head of Growth",
            client=BlankClient(),
        )
    assert dir_leads == []

    # Verify _open_source_web_discovery preserves from_ai=False on directory entries
    with (
        patch("app.services.lead_discovery.lookup_mx_hosts", return_value=["aspmx.l.google.com"]),
        patch("app.services.lead_discovery._scrape_domain_contacts", return_value=[]) as mock_scrape,
    ):
        await _open_source_web_discovery(
            query_spec={"titles": ["Founder"], "web_queries": []},
            seed_domains=[],
            ai_companies=[{"company_name": "DirCo", "domain": "dirco.io", "from_ai": False}],
            max_results=5,
        )
    assert mock_scrape.call_args.args[1]["from_ai"] is False


@pytest.mark.asyncio
async def test_dynamic_stealth_model_discovery_and_gemini_candidate_order():
    from types import SimpleNamespace
    from app.services import llm_router

    fake_settings = SimpleNamespace(
        OPENROUTER_API_KEY="sk-or-v1-live-test",
        OPENROUTER_STEALTH_MODEL="",
        GEMINI_API_KEY="AIza-test-gemini-key",
        GROQ_API_KEY="",
        CLOUDFLARE_AI_API_TOKEN="",
        CLOUDFLARE_ACCOUNT_ID="",
    )

    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "data": [
                    {
                        "id": "stealth/new-alpha",
                        "pricing": {"prompt": "0", "completion": "0"},
                        "architecture": {"output_modalities": ["text"]},
                    },
                    {
                        "id": "google/lyria-clip:free",
                        "pricing": {"prompt": "0", "completion": "0"},
                        "architecture": {"output_modalities": ["audio"]},
                    },
                    {
                        "id": "google/gemma-4-26b-a4b-it:free",
                        "pricing": {"prompt": "0", "completion": "0"},
                        "architecture": {"output_modalities": ["text"]},
                    },
                ]
            }

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, **kwargs):
            return FakeResp()

    with (
        patch.object(llm_router, "get_settings", return_value=fake_settings),
        patch.object(llm_router, "_STEALTH_CATALOG_CACHE", (None, [])),
        patch("app.services.llm_router.time.monotonic", return_value=15.0),
        patch("app.services.llm_router.httpx.AsyncClient", return_value=FakeClient()),
    ):
        stealth_models = await llm_router._get_live_stealth_models("sk-or-v1-live-test")
        candidates = llm_router.build_candidates(dynamic_stealth_models=stealth_models)

    assert stealth_models == ["stealth/new-alpha"]
    ids = [c.provider_id for c in candidates]
    assert ids[0] == "openrouter_stealth"
    assert candidates[0].model == "openrouter/stealth/new-alpha"
    assert ids[1] == "openrouter_free"
    assert "platform_gemini" in ids


@pytest.mark.asyncio
async def test_free_models_per_day_rate_limit_trips_all_free_circuits():
    from types import SimpleNamespace
    from app.services import llm_router

    fake_settings = SimpleNamespace(
        OPENROUTER_API_KEY="sk-or-v1-live-test",
        OPENROUTER_STEALTH_MODEL="",
        GEMINI_API_KEY="AIza-test-gemini-key",
        GROQ_API_KEY="",
        CLOUDFLARE_AI_API_TOKEN="",
        CLOUDFLARE_ACCOUNT_ID="",
    )

    tripped: list[tuple[str, int]] = []

    async def fake_open_circuit(pid: str, ttl_seconds: int = 60, reason: str = ""):
        tripped.append((pid, ttl_seconds))

    async def fake_is_open(pid: str) -> bool:
        return any(t[0] == pid for t in tripped)

    async def fake_acquire(pid: str, rpm: int) -> bool:
        return True

    async def fake_call_single(candidate, **kwargs):
        if candidate.provider_id == "platform_gemini":
            return '{"ok": true}'
        raise RuntimeError("HTTP 429: Rate limit exceeded: free-models-per-day")

    with (
        patch.object(llm_router, "get_settings", return_value=fake_settings),
        patch.object(llm_router, "_get_live_stealth_models", return_value=[]),
        patch.object(llm_router, "is_circuit_open", side_effect=fake_is_open),
        patch.object(llm_router, "try_acquire_provider_slot", side_effect=fake_acquire),
        patch.object(llm_router, "open_circuit", side_effect=fake_open_circuit),
        patch.object(llm_router, "close_circuit", return_value=None),
        patch.object(llm_router, "_call_single_provider", side_effect=fake_call_single),
    ):
        res = await llm_router.complete_text(
            messages=[{"role": "user", "content": "hi"}],
            json_mode=True,
            require_json=True,
        )

    assert res["provider_id"] == "platform_gemini"
    assert res["parsed"] == {"ok": True}
    tripped_ids = {pid for pid, ttl in tripped if ttl == 300}
    assert "openrouter_free" in tripped_ids
    assert "openrouter_gemma_26b" in tripped_ids
    assert "platform_gemini" not in tripped_ids


@pytest.mark.asyncio
async def test_builtin_fallback_engine_covers_all_ai_workflows_and_health():
    from app.services import llm_router

    with (
        patch.object(
            llm_router,
            "complete_json",
            side_effect=llm_router.AllProvidersExhaustedError("Simulated free-models-per-day limit"),
        ),
        patch.object(llm_router, "_get_live_stealth_models", return_value=[]),
    ):
        ctx_res = await llm_router.analyze_context_and_generate_questions(
            extracted_markdown="SkillBun helps CS students worldwide with coding roadmaps. https://skillbun.tech",
            raw_text="CS students worldwide",
        )
        assert ctx_res["provider"] == "fallback_engine"
        bs = ctx_res["result"]["business_summary"]
        assert bs["company_name"] == "Skillbun"
        assert len(ctx_res["result"]["cross_questions"]) >= 4

        icp_res = await llm_router.synthesize_icp_blueprint(
            bs,
            "SkillBun helps CS students worldwide",
            [{"question": q["question"], "field": q["field"], "answer": q["suggested_answer"]} for q in ctx_res["result"]["cross_questions"]],
        )
        assert icp_res["provider"] == "fallback_engine"
        icp = icp_res["blueprint"]
        assert icp["audience_mode"] == "B2B2C_PARTNERS"

        draft_res = await llm_router.generate_personalized_sequence_for_lead(
            icp_blueprint=icp,
            business_summary=bs,
            lead={
                "first_name": "Maya",
                "job_title": "Chapter Lead",
                "company_name": "UCLA ACM",
                "company_website": "https://uclaacm.com",
                "email": "acm@ucla.edu",
                "enrichment_data": {"company_summary": "University CS student chapter"},
            },
            custom_prompt_template="Write to {{first_name}} at {{company_name}}",
            system_prompt_template="",
            sequence_steps=[
                {"step_order": 1, "delay_days": 0, "prompt_instruction": "Initial", "reply_in_thread": True},
                {"step_order": 2, "delay_days": 3, "prompt_instruction": "Follow-up", "reply_in_thread": True},
            ],
        )
        assert draft_res["provider"] == "fallback_engine"
        assert len(draft_res["emails"]) == 2
        assert draft_res["emails"][0]["qa_score"] >= 85
        assert draft_res["emails"][1]["subject"].startswith("Re: ")

        opt_res = await llm_router.optimize_prompt_template("Write an email", icp, bs)
        assert opt_res["provider"] == "fallback_engine"
        assert "{{first_name}}" in opt_res["optimized_prompt"]

        reply_res = await llm_router.draft_reply_to_prospect(
            "Maya Lin", "UCLA ACM", "Student workshop", "Sounds interesting, tell me more.", [], icp, bs
        )
        assert reply_res["provider"] == "fallback_engine"
        assert reply_res["subject"] == "Re: Student workshop"

        health = await llm_router.get_llm_health_snapshot()
        assert any(h["provider_id"] == "fallback_engine" and h["status"] == "HEALTHY" for h in health)


@pytest.mark.asyncio
async def test_github_student_orgs_html_parser_and_known_email_mx_check():
    from app.services.lead_discovery import _discover_github_student_orgs, _scrape_domain_contacts

    seen_urls: list[str] = []

    class MockResp:
        def __init__(self, status_code: int, json_data=None, text: str = ""):
            self.status_code = status_code
            self._json = json_data
            self.text = text

        def json(self):
            return self._json

    class MockClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None, headers=None):
            seen_urls.append(url)
            if "api.github.com/search/users" in url:
                return MockResp(200, {"items": [{"login": "uclaacm"}]})
            if url == "https://github.com/uclaacm":
                html = (
                    '<html><h1 class="h2 lh-condensed">ACM at UCLA</h1>'
                    '<a itemprop="url" href="https://uclaacm.github.io">uclaacm.github.io</a>'
                    '<a href="mailto:officers@uclaacm.com">officers@uclaacm.com</a></html>'
                )
                return MockResp(200, text=html)
            return MockResp(404)

    with patch("app.services.lead_discovery.httpx.AsyncClient", return_value=MockClient()):
        orgs = await _discover_github_student_orgs({"titles": ["CS Club President"]}, limit=3)

    assert len(orgs) == 1
    assert orgs[0]["domain"] == "uclaacm.github.io"
    assert orgs[0]["company_name"] == "ACM at UCLA"
    assert orgs[0]["known_email"] == "officers@uclaacm.com"
    assert all("/orgs/" not in u for u in seen_urls)

    # Known email MX check should check known_email's domain first even if website domain differs
    mx_checked: list[str] = []

    async def fake_mx(domain: str):
        mx_checked.append(domain)
        return ["mx.uclaacm.com"] if domain == "uclaacm.com" else []

    with patch("app.services.lead_discovery.lookup_mx_hosts", side_effect=fake_mx):
        leads = await _scrape_domain_contacts(
            "uclaacm.github.io",
            {
                "company_name": "ACM at UCLA",
                "known_email": "officers@uclaacm.com",
                "target_job_title": "CS Club President",
                "from_github": True,
                "from_ai": False,
            },
            default_title="CS Club President",
        )

    assert mx_checked == ["uclaacm.com"]
    assert len(leads) == 1
    assert leads[0]["email"] == "officers@uclaacm.com"
    assert leads[0]["source"] == "github_api"

