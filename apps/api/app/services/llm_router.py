from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

import httpx
import litellm
from json_repair import repair_json

logger = logging.getLogger("signalsdr.llm")

from app.core.config import get_settings
from app.core.redis_client import (
    close_circuit,
    get_circuit_states,
    is_circuit_open,
    open_circuit,
    try_acquire_provider_slot,
)
from app.services.copy_qa import grade_cold_email, render_liquid_conditionals, render_spintax

litellm.suppress_debug_info = True


class AllProvidersExhaustedError(RuntimeError):
    """Raised when every configured LLM provider is rate-limited, tripped, or missing."""


@dataclass
class ProviderCandidate:
    provider_id: str
    label: str
    model: str
    api_key: str
    is_byok: bool = False
    account_id: str = ""
    rpm_limit: int = 25


DEFAULT_PROVIDER_ORDER = [
    "byok_openrouter",
    "byok_groq",
    "byok_openai",
    "byok_anthropic",
    "byok_gemini",
    "openrouter_free",
    "openrouter_gemma_26b",
    "openrouter_gemma_31b",
    "openrouter_nemotron_super",
    "openrouter_nemotron_lightning",
    "openrouter_muse_ember",
    "openrouter_nemotron_nano",
    "groq_free",
    "groq_qwen_free",
    "cloudflare_free",
]


def _extract_json_block(raw: str) -> Any:
    cleaned = raw.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    try:
        return json.loads(cleaned, strict=False)
    except json.JSONDecodeError:
        obj_start = cleaned.find("{")
        arr_start = cleaned.find("[")
        starts = [i for i in (obj_start, arr_start) if i != -1]
        if starts:
            start = min(starts)
            end = max(cleaned.rfind("}"), cleaned.rfind("]"))
            snippet = cleaned[start : end + 1] if end > start else cleaned[start:]
            try:
                return json.loads(snippet, strict=False)
            except json.JSONDecodeError:
                repaired = repair_json(snippet, return_objects=True)
                if isinstance(repaired, (dict, list)) and repaired:
                    return repaired
        repaired_full = repair_json(cleaned, return_objects=True)
        if isinstance(repaired_full, (dict, list)) and repaired_full:
            return repaired_full
        raise


def build_candidates(byok_keys: Optional[Dict[str, str]] = None) -> List[ProviderCandidate]:
    settings = get_settings()
    byok = byok_keys or {}
    candidates: List[ProviderCandidate] = []

    if byok.get("groq_api_key"):
        candidates.append(
            ProviderCandidate(
                provider_id="byok_groq",
                label="BYOK Groq",
                model="groq/openai/gpt-oss-120b",
                api_key=byok["groq_api_key"],
                is_byok=True,
                rpm_limit=60,
            )
        )
    if byok.get("openrouter_api_key"):
        candidates.append(
            ProviderCandidate(
                provider_id="byok_openrouter",
                label="BYOK OpenRouter",
                model="openrouter/openrouter/free",
                api_key=byok["openrouter_api_key"],
                is_byok=True,
                rpm_limit=60,
            )
        )
    if byok.get("openai_api_key"):
        candidates.append(
            ProviderCandidate(
                provider_id="byok_openai",
                label="BYOK OpenAI",
                model="openai/gpt-4o-mini",
                api_key=byok["openai_api_key"],
                is_byok=True,
                rpm_limit=120,
            )
        )
    if byok.get("anthropic_api_key"):
        candidates.append(
            ProviderCandidate(
                provider_id="byok_anthropic",
                label="BYOK Anthropic",
                model="anthropic/claude-3-5-haiku-latest",
                api_key=byok["anthropic_api_key"],
                is_byok=True,
                rpm_limit=60,
            )
        )
    if byok.get("gemini_api_key"):
        candidates.append(
            ProviderCandidate(
                provider_id="byok_gemini",
                label="BYOK Gemini",
                model="gemini/gemini-2.0-flash",
                api_key=byok["gemini_api_key"],
                is_byok=True,
                rpm_limit=60,
            )
        )

    # Platform Free Waterfall (Live OpenRouter Auto/Free -> Groq Free -> Cloudflare Workers AI)
    if settings.OPENROUTER_API_KEY:
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_free",
                label="OpenRouter Auto (:free)",
                model="openrouter/openrouter/free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=24,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_gemma_26b",
                label="OpenRouter Gemma 4 26B (:free)",
                model="openrouter/google/gemma-4-26b-a4b-it:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=24,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_gemma_31b",
                label="OpenRouter Gemma 4 31B (:free)",
                model="openrouter/google/gemma-4-31b-it:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=24,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_nemotron_super",
                label="OpenRouter Nemotron 3.5 Super (:free)",
                model="openrouter/nvidia/nemotron-3.5-super-vl:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=20,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_nemotron_lightning",
                label="OpenRouter Nemotron Lightning (:free)",
                model="openrouter/nvidia/nemotron-3.5-lightning:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=20,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_muse_ember",
                label="OpenRouter Muse Ember (:free)",
                model="openrouter/meta/muse-ember-1.1:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=20,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="openrouter_nemotron_nano",
                label="OpenRouter Nemotron 30B (:free)",
                model="openrouter/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
                api_key=settings.OPENROUTER_API_KEY,
                rpm_limit=20,
            )
        )
    if settings.GROQ_API_KEY:
        candidates.append(
            ProviderCandidate(
                provider_id="groq_free",
                label="Groq Free (GPT-OSS 120B)",
                model="groq/openai/gpt-oss-120b",
                api_key=settings.GROQ_API_KEY,
                rpm_limit=28,
            )
        )
        candidates.append(
            ProviderCandidate(
                provider_id="groq_qwen_free",
                label="Groq Free (Qwen 3.8 27B)",
                model="groq/qwen/qwen3.8-27b",
                api_key=settings.GROQ_API_KEY,
                rpm_limit=28,
            )
        )
    if settings.CLOUDFLARE_AI_API_TOKEN and settings.CLOUDFLARE_ACCOUNT_ID:
        candidates.append(
            ProviderCandidate(
                provider_id="cloudflare_free",
                label="Cloudflare Workers AI",
                model="@cf/meta/llama-3.3-70b-instruct-fp8-fast",
                api_key=settings.CLOUDFLARE_AI_API_TOKEN,
                account_id=settings.CLOUDFLARE_ACCOUNT_ID,
                rpm_limit=20,
            )
        )
    return candidates


async def _call_cloudflare_ai(
    candidate: ProviderCandidate,
    messages: List[Dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> str:
    url = (
        f"https://api.cloudflare.com/client/v4/accounts/"
        f"{candidate.account_id}/ai/run/{candidate.model}"
    )
    headers = {"Authorization": f"Bearer {candidate.api_key}"}
    payload = {
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    async with httpx.AsyncClient(timeout=httpx.Timeout(18.0, connect=4.0)) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code in (429, 500, 502, 503, 504):
            raise RuntimeError(f"Cloudflare AI HTTP {resp.status_code}: {resp.text[:200]}")
        resp.raise_for_status()
        data = resp.json()
        result = data.get("result", {})
        return result.get("response") or result.get("text") or ""


async def _call_openrouter_direct(
    candidate: ProviderCandidate,
    messages: List[Dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> str:
    settings = get_settings()
    model_id = candidate.model[len("openrouter/") :] if candidate.model.startswith("openrouter/") else candidate.model
    headers = {
        "Authorization": f"Bearer {candidate.api_key}",
        "HTTP-Referer": settings.FRONTEND_URL or "https://signalsdr.vercel.app",
        "X-Title": "SignalSDR",
    }
    payload: Dict[str, Any] = {
        "model": model_id,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max(max_tokens, 6000),
    }
    if "nemotron" in model_id:
        payload["reasoning"] = {"effort": "none"}
    elif model_id == "openrouter/free":
        payload["reasoning"] = {"effort": "minimal"}

    read_timeout = 24.0 if max_tokens >= 2500 else 16.0
    attempts = 2 if model_id == "openrouter/free" else 1
    async with httpx.AsyncClient(timeout=httpx.Timeout(read_timeout, connect=4.0)) as client:
        for attempt in range(attempts):
            resp = await client.post("https://openrouter.ai/api/v1/chat/completions", headers=headers, json=payload)
            if resp.status_code in (400, 404, 429, 500, 502, 503, 504):
                raise RuntimeError(f"OpenRouter HTTP {resp.status_code}: {resp.text[:200]}")
            resp.raise_for_status()
            data = resp.json()
            if data.get("error"):
                err = data["error"]
                code = err.get("code")
                msg = err.get("message") or str(err)
                raise RuntimeError(f"OpenRouter error {code}: {msg[:200]}")
            choices = data.get("choices") or []
            msg_obj = (choices[0].get("message") or {}) if choices else {}
            content = (msg_obj.get("content") or "").strip()
            if not content:
                # Some reasoning models emit JSON in reasoning field when content is empty
                reasoning_txt = (msg_obj.get("reasoning") or msg_obj.get("reasoning_content") or "").strip()
                if "{" in reasoning_txt and "}" in reasoning_txt:
                    content = reasoning_txt
            if content:
                return content
            if attempt < attempts - 1:
                await asyncio.sleep(0.25)
                continue
        raise ValueError(f"{candidate.provider_id} returned empty completion content")


async def _call_single_provider(
    candidate: ProviderCandidate,
    messages: List[Dict[str, str]],
    temperature: float,
    max_tokens: int,
    response_format: Optional[Dict[str, str]] = None,
) -> str:
    if candidate.provider_id == "cloudflare_free":
        return await _call_cloudflare_ai(candidate, messages, temperature, max_tokens)

    if candidate.model.startswith("openrouter/"):
        return await _call_openrouter_direct(candidate, messages, temperature, max_tokens)

    kwargs: Dict[str, Any] = {
        "model": candidate.model,
        "messages": messages,
        "api_key": candidate.api_key,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "timeout": 14,
        "num_retries": 0,
    }
    if response_format and (
        candidate.model.startswith("openai/") or candidate.model.startswith("gemini/")
    ):
        kwargs["response_format"] = response_format

    response = await litellm.acompletion(**kwargs)
    content = (response.choices[0].message.content or "").strip()
    if not content:
        raise ValueError(f"{candidate.provider_id} returned empty completion content")
    return content


def _is_retryable_provider_error(exc: Exception) -> bool:
    if isinstance(exc, (httpx.TimeoutException, asyncio.TimeoutError, TimeoutError)):
        return True
    if "timeout" in type(exc).__name__.lower():
        return True
    msg = str(exc).lower()
    status_code = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)
    if status_code in (400, 404, 429, 500, 502, 503, 504):
        return True
    needles = (
        "http 400", "http 404", "429", "rate limit", "rate_limit", "quota",
        "too many requests", "timeout", "timed out", "503", "502", "model_not_found", "not a valid model",
    )
    return any(n in msg for n in needles)


async def complete_text(
    messages: List[Dict[str, str]],
    byok_keys: Optional[Dict[str, str]] = None,
    temperature: float = 0.4,
    max_tokens: int = 1600,
    json_mode: bool = False,
    require_json: bool = False,
    respect_token_bucket: bool = True,
) -> Dict[str, Any]:
    """
    Executes an LLM call across the configured BYOK + free-tier waterfall
    with Redis-backed circuit breakers (60s open on 429/5xx) and JSON validation fallback.
    """
    candidates = build_candidates(byok_keys)
    if not candidates:
        raise AllProvidersExhaustedError(
            "No LLM API keys configured. Add a free OpenRouter/Groq key in .env or workspace BYOK Settings."
        )

    errors: List[str] = []
    for candidate in candidates:
        try:
            if await is_circuit_open(candidate.provider_id):
                errors.append(f"{candidate.provider_id}: circuit_open")
                continue
        except RuntimeError:
            # Redis not initialized in isolated unit-test context
            pass

        if respect_token_bucket:
            try:
                allowed = await try_acquire_provider_slot(candidate.provider_id, candidate.rpm_limit)
                if not allowed:
                    errors.append(f"{candidate.provider_id}: rpm_bucket_full")
                    continue
            except RuntimeError:
                pass

        try:
            resp_fmt = {"type": "json_object"} if json_mode else None
            content = await _call_single_provider(
                candidate,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                response_format=resp_fmt,
            )
            parsed_json: Any = None
            if require_json:
                parsed_json = _extract_json_block(content)

            try:
                await close_circuit(candidate.provider_id)
            except RuntimeError:
                pass
            return {
                "content": content,
                "parsed": parsed_json,
                "provider_id": candidate.provider_id,
                "model": candidate.model,
            }
        except (json.JSONDecodeError, ValueError) as exc:
            # Empty or malformed JSON output from this model: trip short CB for single models so broken models are skipped
            msg = f"{candidate.provider_id}: {type(exc).__name__}: {str(exc)[:140]}"
            logger.warning("LLM JSON fallback -> %s", msg)
            errors.append(msg)
            if "empty completion" in str(exc).lower() and candidate.provider_id not in ("openrouter_free", "byok_openrouter"):
                try:
                    await open_circuit(candidate.provider_id, ttl_seconds=45, reason=str(exc)[:120])
                except RuntimeError:
                    pass
            await asyncio.sleep(0.05)
            continue
        except Exception as exc:
            err_msg = f"{candidate.provider_id}: {type(exc).__name__}: {str(exc)[:180]}"
            logger.warning("LLM provider fallback -> %s", err_msg)
            errors.append(err_msg)
            if _is_retryable_provider_error(exc):
                try:
                    await open_circuit(candidate.provider_id, ttl_seconds=30, reason=str(exc)[:120])
                except RuntimeError:
                    pass
            await asyncio.sleep(0.05)
            continue

    raise AllProvidersExhaustedError("All LLM providers failed or tripped: " + " | ".join(errors))


async def complete_json(
    system_prompt: str,
    user_prompt: str,
    byok_keys: Optional[Dict[str, str]] = None,
    temperature: float = 0.2,
    max_tokens: int = 3500,
) -> Dict[str, Any]:
    messages = [
        {"role": "system", "content": "Return valid JSON only. No markdown commentary."},
        {"role": "user", "content": f"{system_prompt}\n\n{user_prompt}"},
    ]
    res = await complete_text(
        messages=messages,
        byok_keys=byok_keys,
        temperature=temperature,
        max_tokens=max(max_tokens, 3000),
        json_mode=True,
        require_json=True,
    )
    return {
        "data": res["parsed"],
        "provider_id": res["provider_id"],
        "model": res["model"],
    }


async def get_llm_health_snapshot(byok_keys: Optional[Dict[str, str]] = None) -> List[Dict[str, Any]]:
    candidates = build_candidates(byok_keys)
    provider_ids = [c.provider_id for c in candidates] or DEFAULT_PROVIDER_ORDER
    try:
        states = await get_circuit_states(provider_ids)
    except RuntimeError:
        states = {}

    snapshot: List[Dict[str, Any]] = []
    for c in candidates:
        st = states.get(c.provider_id, {"open": False, "reason": None, "retry_in_seconds": 0})
        snapshot.append(
            {
                "provider_id": c.provider_id,
                "label": c.label,
                "model": c.model,
                "is_byok": c.is_byok,
                "status": "TRIPPED" if st["open"] else "HEALTHY",
                "retry_in_seconds": st["retry_in_seconds"],
                "reason": st["reason"],
            }
        )
    return snapshot


# ==============================================================================
# High-Level Domain AI Prompts (Modules 1, 2, 4)
# ==============================================================================

SPAM_TRIGGER_WORDS = {
    "guaranteed",
    "100% free",
    "act now",
    "limited time",
    "risk-free",
    "buy now",
    "click below",
    "make money",
    "winner",
    "urgent",
    "no obligation",
    "miracle",
}


def detect_spam_triggers(text: str) -> List[str]:
    lowered = text.lower()
    return [word for word in sorted(SPAM_TRIGGER_WORDS) if word in lowered]


async def analyze_context_and_generate_questions(
    extracted_markdown: str,
    raw_text: Optional[str] = None,
    byok_keys: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    system = (
        "You are an elite B2B GTM strategist and AI Sales Development Representative architect. "
        "Analyze the user's business context, extract a crisp business profile summary, perform a gap analysis "
        "against required ICP fields (Target Buyer Industry / Partner Organization Type, Company Size, Geography, "
        "Buyer Persona / Decision-Maker Job Titles, Primary Pain Point, Proof / Case Study, Desired CTA), and ask ONLY "
        "4 to 7 sharp, non-redundant cross-questions to lock down the ICP and messaging angles. "
        "CRITICAL: Distinguish B2B buyers from B2C end-users. SignalSDR discovers B2B organizations/domains (not personal @gmail consumers). "
        "If the product serves individual end-users like students, learners, or job seekers, include a question clarifying which "
        "B2B distribution partners or organizations to target (e.g. University CS Departments, Student Coding Clubs, Hackathons, Bootcamps, or Employer L&D teams)."
    )
    user = f"""
Analyze this business context and output JSON with this exact schema:
{{
  "business_summary": {{
    "company_name": "string",
    "product_summary": "2-3 sentence crisp description",
    "pricing_model": "string or Unknown",
    "core_features": ["string"],
    "social_proof": ["string"],
    "differentiators": ["string"]
  }},
  "detected_gaps": ["Target Industry"],
  "cross_questions": [
    {{
      "id": "q1",
      "field": "target_industry | company_size | geography | buyer_persona | pain_point | proof_point | desired_cta | tone",
      "question": "Short sharp question",
      "why_it_matters": "1-line reason",
      "quick_chips": ["Option A", "Option B", "Option C"],
      "suggested_answer": "Optional pre-filled guess based on context"
    }}
  ]
}}

RAW USER PITCH:
{(raw_text or '')[:2500]}

EXTRACTED WEBSITE / DOCUMENT MARKDOWN:
{extracted_markdown[:5000]}
"""
    result = await complete_json(system, user, byok_keys=byok_keys, temperature=0.25, max_tokens=4096)
    data = result["data"]
    questions = data.get("cross_questions") or []
    # Enforce 4-7 targeted questions bound
    if len(questions) > 7:
        data["cross_questions"] = questions[:7]
    return {"result": data, "provider": result["provider_id"]}


async def synthesize_icp_blueprint(
    business_summary: Dict[str, Any],
    extracted_markdown: str,
    qa_pairs: List[Dict[str, Any]],
    byok_keys: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    system = (
        "You are a precision B2B outbound strategist. Synthesize the business summary and the user's "
        "cross-question answers into a locked, actionable Ideal Customer Profile (ICP) & Value Proposition Blueprint. "
        "CRITICAL RULES: "
        "1. target_industries and search_keywords MUST describe the BUYER or PARTNER ORGANIZATIONS who will receive outreach — NEVER the sender's own product category or direct competitors. "
        "2. If the user targets individual end-users (e.g. CS students, consumers, job seekers, freelancers), set audience_mode to 'B2B2C_PARTNERS' (or 'B2C_INDIVIDUAL'), pivot target_industries & buyer_personas to real B2B distribution partners/institutions (e.g. University CS Departments, Student Developer Clubs, Hackathons, Coding Bootcamps, Career Centers) instead of competing platforms, and list competitor categories in excluded_competitor_keywords."
    )
    user = f"""
Output strict JSON matching this schema:
{{
  "audience_mode": "B2B | B2B2C_PARTNERS | B2C_INDIVIDUAL",
  "target_industries": ["string"],
  "company_size": {{
    "min_employees": 10,
    "max_employees": 250,
    "label": "10-250 employees (Seed to Series B)"
  }},
  "geographies": ["United States", "United Kingdom"],
  "buyer_personas": ["VP of Sales", "Founder", "Head of Growth"],
  "primary_pain_point": "string",
  "value_proposition": "1-2 sentence sharp value prop",
  "proof_points": ["string"],
  "messaging_angles": [
    {{ "angle_name": "string", "hook": "string" }}
  ],
  "tone_of_voice": "Direct | Consultative | Casual",
  "desired_cta": "string",
  "search_keywords": ["string"],
  "excluded_competitor_keywords": ["string"]
}}

BUSINESS SUMMARY:
{json.dumps(business_summary)}

CROSS-QUESTION ANSWERS:
{json.dumps(qa_pairs)}

CONTEXT SNIPPET:
{extracted_markdown[:4000]}
"""
    result = await complete_json(system, user, byok_keys=byok_keys, temperature=0.2, max_tokens=1800)
    return {"blueprint": result["data"], "provider": result["provider_id"]}


async def generate_personalized_sequence_for_lead(
    icp_blueprint: Dict[str, Any],
    business_summary: Dict[str, Any],
    lead: Dict[str, Any],
    custom_prompt_template: str,
    system_prompt_template: str,
    sequence_steps: List[Dict[str, Any]],
    byok_keys: Optional[Dict[str, str]] = None,
    variant_label: str = "A",
    variant_instruction: str = "",
) -> Dict[str, Any]:
    raw_enrichment = lead.get("enrichment_data") or {}
    if isinstance(raw_enrichment, str):
        try:
            enrichment = json.loads(raw_enrichment)
        except Exception:
            enrichment = {}
    else:
        enrichment = raw_enrichment if isinstance(raw_enrichment, dict) else {}

    raw_evidence = lead.get("evidence_ledger") or []
    if isinstance(raw_evidence, str):
        try:
            evidence_ledger = json.loads(raw_evidence)
        except Exception:
            evidence_ledger = []
    else:
        evidence_ledger = raw_evidence if isinstance(raw_evidence, list) else []

    company_summary = (
        enrichment.get("company_summary")
        or enrichment.get("match_reason")
        or enrichment.get("meta_description")
        or enrichment.get("headline")
        or f"{lead.get('company_name') or 'their team'} in B2B software"
    )
    tech_stack = enrichment.get("tech_stack") or []
    hiring_signal = enrichment.get("hiring_signal") or ""
    aeo_finding = enrichment.get("aeo_finding") or ""
    signals_summary = enrichment.get("signals_summary") or (
        f"Uses {', '.join(tech_stack[:4])}" if tech_stack else ""
    )
    evidence_claims = [str(ev.get("claim") or "") for ev in evidence_ledger if isinstance(ev, dict) and ev.get("claim")]
    variables = {
        "first_name": lead.get("first_name") or "there",
        "last_name": lead.get("last_name") or "",
        "company_name": lead.get("company_name") or "your company",
        "job_title": lead.get("job_title") or "Leader",
        "company_summary": str(company_summary)[:500],
        "signals": str(signals_summary)[:260] or "Growing online B2B team",
        "hiring_signal": str(hiring_signal)[:220],
        "aeo_finding": str(aeo_finding)[:220],
        "evidence": "; ".join(evidence_claims[:3])[:350],
        "tech_stack": ", ".join(tech_stack[:5]) if tech_stack else "",
        "value_prop": icp_blueprint.get("value_proposition") or business_summary.get("product_summary", ""),
        "cta": icp_blueprint.get("desired_cta") or "Worth a 10-minute chat next week?",
        "pain_point": icp_blueprint.get("primary_pain_point") or "",
    }

    rendered_instruction = render_liquid_conditionals(custom_prompt_template, variables)
    for k, v in variables.items():
        rendered_instruction = rendered_instruction.replace("{{" + k + "}}", str(v))
    rendered_instruction = render_spintax(rendered_instruction, seed=f"{lead.get('email','')}-{variant_label}")

    sys_prompt = (
        system_prompt_template.strip()
        or "You write hyper-personalized, human-sounding plain-text B2B cold emails. "
        "Keep every email under 105 words, zero fluff, zero AI slop ('hope this finds you well', 'delve', 'game-changer', 'picture this'), "
        "only reference verified facts from PROSPECT VARIABLES / EVIDENCE LEDGER, one crisp low-friction CTA, and plain-text formatting."
    )

    steps_spec = [
        {
            "step_number": s.get("step_order", idx + 1),
            "delay_days": s.get("delay_days", 0),
            "instruction": s.get("prompt_instruction", ""),
            "reply_in_thread": s.get("reply_in_thread", True),
        }
        for idx, s in enumerate(sequence_steps)
    ]

    variant_block = f"\nA/B TEST ANGLE (Variant {variant_label}): {variant_instruction}" if variant_instruction else ""

    user_prompt = f"""
Generate a personalized multi-step cold email sequence for this prospect.

PROSPECT VARIABLES:
{json.dumps(variables)}

EVIDENCE LEDGER (ONLY cite company facts from this ledger or PROSPECT VARIABLES — NEVER invent facts):
{json.dumps(evidence_ledger[:6])}

ICP BLUEPRINT:
{json.dumps(icp_blueprint)}

CUSTOM PROMPT INSTRUCTION:
{rendered_instruction}{variant_block}

SEQUENCE STEPS TO GENERATE:
{json.dumps(steps_spec)}

Rules:
1. Step 1 must have a concise, specific, lowercase/natural subject line (2-6 words, under 45 chars, zero clickbait).
2. Follow-ups with reply_in_thread=true must use "Re: <Step 1 Subject>" as their subject.
3. Plain text only (no HTML, no markdown bold/bullets). Keep each email 50-105 words.
4. End Step 1 with the exact low-friction CTA tone requested.
5. Never use cliché AI phrases ("hope this finds you well", "picture this", "delve", "synergy", "game-changer", "touching base").

Return strict JSON:
{{
  "emails": [
    {{
      "step_number": 1,
      "subject": "string",
      "body_text": "string"
    }}
  ]
}}
"""
    res = await complete_json(sys_prompt, user_prompt, byok_keys=byok_keys, temperature=0.45, max_tokens=1800)
    emails = res["data"].get("emails") or []
    step1_subj = emails[0]["subject"] if emails else f"Quick question for {variables['company_name']}"
    target_dom = str(lead.get("company_website") or "").replace("https://", "").replace("http://", "").split("/")[0]
    for idx, em in enumerate(emails):
        em["step_number"] = int(em.get("step_number") or (idx + 1))
        em["variant_label"] = variant_label
        em["subject"] = render_spintax(str(em.get("subject") or ""), seed=f"{lead.get('email','')}-{idx}-{variant_label}")
        em["body_text"] = render_spintax(str(em.get("body_text") or ""), seed=f"{lead.get('email','')}-body-{idx}-{variant_label}")
        if idx > 0 and (steps_spec[idx]["reply_in_thread"] if idx < len(steps_spec) else True):
            if not str(em.get("subject", "")).lower().startswith("re:"):
                em["subject"] = f"Re: {step1_subj}"
        qa = grade_cold_email(em.get("subject", ""), em.get("body_text", ""), target_domain=target_dom)
        em["qa_score"] = qa["qa_score"]
        em["qa_grade"] = qa["grade"]
        em["qa_warnings"] = qa["issues"]
        em["spam_warnings"] = qa["spam_triggers"] or detect_spam_triggers(f"{em.get('subject', '')} {em.get('body_text', '')}")
    return {"emails": emails, "provider": res["provider_id"]}


async def optimize_prompt_template(
    prompt_template: str,
    icp_blueprint: Dict[str, Any],
    business_summary: Dict[str, Any],
    byok_keys: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """Rewrites a user's prompt template into a sharper, spam-free cold outreach prompt keeping {{vars}}."""
    system = "You are a world-class B2B cold email copywriter. Output valid JSON only."
    user = f"""
Improve this outbound email prompt template so the resulting AI emails sound peer-to-peer, under 90 words, zero spam buzzwords, and leverage relevant personalization variables among {{first_name}}, {{company_name}}, {{job_title}}, {{company_summary}}, {{signals}}, {{value_prop}}, {{pain_point}}, {{cta}}.

CURRENT PROMPT:
{prompt_template}

BUSINESS SUMMARY:
{json.dumps(business_summary)}

ICP BLUEPRINT:
{json.dumps(icp_blueprint)}

Output JSON:
{{
  "optimized_prompt": "string prompt template",
  "rationale": "1 short sentence explaining improvements"
}}
"""
    res = await complete_json(system, user, byok_keys=byok_keys, temperature=0.35, max_tokens=1000)
    return {
        "optimized_prompt": str(res["data"].get("optimized_prompt") or prompt_template).strip(),
        "rationale": str(res["data"].get("rationale") or "Tightened structure and personalization hooks.").strip(),
        "provider": res["provider_id"],
    }


async def draft_reply_to_prospect(
    prospect_name: str,
    company_name: str,
    inbound_subject: str,
    inbound_body: str,
    outbound_thread: List[Dict[str, Any]],
    icp_blueprint: Dict[str, Any],
    business_summary: Dict[str, Any],
    byok_keys: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """Generates a concise, polite, ready-to-send B2B reply addressing the prospect's message."""
    system = "You are an experienced founder/AE replying to an inbound B2B email response. Output valid JSON only."
    user = f"""
Draft a clear, natural plain-text reply to this prospect. Address their question or timing directly, keep it 40-85 words, zero hype, and propose a crisp next step matching the desired CTA.

PROSPECT: {prospect_name} at {company_name}
INBOUND SUBJECT: {inbound_subject}
PROSPECT MESSAGE:
{inbound_body[:1500]}

PRIOR THREAD:
{json.dumps(outbound_thread[-2:] if outbound_thread else [])}

OUR OFFER & CTA:
Value prop: {icp_blueprint.get('value_proposition') or business_summary.get('product_summary', '')}
CTA: {icp_blueprint.get('desired_cta') or 'Happy to share a brief walkthrough or answer any questions.'}

Output JSON:
{{
  "subject": "Re: ...",
  "body_text": "plain-text reply"
}}
"""
    res = await complete_json(system, user, byok_keys=byok_keys, temperature=0.35, max_tokens=1000)
    subj = str(res["data"].get("subject") or "").strip()
    if not subj:
        clean_sub = inbound_subject or "Quick follow-up"
        subj = clean_sub if clean_sub.lower().startswith("re:") else f"Re: {clean_sub}"
    return {
        "subject": subj,
        "body_text": str(res["data"].get("body_text") or "").strip(),
        "provider": res["provider_id"],
    }
