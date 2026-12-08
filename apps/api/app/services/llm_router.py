from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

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
    "openrouter_stealth",
    "openrouter_free",
    "openrouter_gemma_26b",
    "openrouter_gemma_31b",
    "openrouter_nemotron_super",
    "openrouter_nemotron_lightning",
    "openrouter_muse_ember",
    "openrouter_nemotron_nano",
    "platform_gemini",
    "groq_free",
    "groq_qwen_free",
    "cloudflare_free",
]

_STEALTH_CATALOG_CACHE: Tuple[Optional[float], List[str]] = (None, [])


async def _get_live_stealth_models(api_key: str) -> List[str]:
    """
    Dynamically queries OpenRouter's public /models catalog (cached 15m) for active
    zero-cost stealth/alpha text models so retired stealth models never break routing
    and newly launched stealth models are adopted automatically.
    """
    global _STEALTH_CATALOG_CACHE
    settings = get_settings()
    pinned = (settings.OPENROUTER_STEALTH_MODEL or "").strip()
    if not api_key or api_key.startswith(("fake", "sk-or-test")):
        return [pinned] if pinned else []

    now = time.monotonic()
    cached_at, cached_models = _STEALTH_CATALOG_CACHE
    if cached_at is not None and (now - cached_at) < 900:
        out = list(cached_models)
        if pinned and pinned not in out:
            out.insert(0, pinned)
        return out

    found: List[str] = []
    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            resp = await client.get("https://openrouter.ai/api/v1/models")
            if resp.status_code == 200:
                for m in resp.json().get("data") or []:
                    mid = str(m.get("id") or "")
                    pricing = m.get("pricing") or {}
                    pr = str(pricing.get("prompt", ""))
                    cp = str(pricing.get("completion", ""))
                    mods = (m.get("architecture") or {}).get("output_modalities") or ["text"]
                    if "text" not in mods:
                        continue
                    if pr not in ("0", "0.0", "0.00") or cp not in ("0", "0.0", "0.00"):
                        continue
                    if mid.startswith("stealth/") or (
                        not mid.endswith(":free")
                        and mid != "openrouter/free"
                        and not any(bad in mid for bad in ("lyria", "whisper", "tts", "image"))
                    ):
                        found.append(mid)
    except Exception:
        return [pinned] if pinned else list(cached_models)

    _STEALTH_CATALOG_CACHE = (now, found)
    out = list(found)
    if pinned and pinned not in out:
        out.insert(0, pinned)
    return out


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


def build_candidates(
    byok_keys: Optional[Dict[str, str]] = None,
    dynamic_stealth_models: Optional[List[str]] = None,
) -> List[ProviderCandidate]:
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

    # Platform Free Waterfall (Live OpenRouter Stealth -> OpenRouter Free -> Gemini -> Groq -> Cloudflare)
    if settings.OPENROUTER_API_KEY:
        stealth_list = list(dynamic_stealth_models or [])
        pinned_stealth = (settings.OPENROUTER_STEALTH_MODEL or "").strip()
        if pinned_stealth and pinned_stealth not in stealth_list:
            stealth_list.insert(0, pinned_stealth)
        for idx, sm in enumerate(stealth_list[:2]):
            model_ref = sm if sm.startswith("openrouter/") else f"openrouter/{sm}"
            candidates.append(
                ProviderCandidate(
                    provider_id="openrouter_stealth" if idx == 0 else f"openrouter_stealth_{idx}",
                    label=f"OpenRouter Stealth ({sm})",
                    model=model_ref,
                    api_key=settings.OPENROUTER_API_KEY,
                    rpm_limit=30,
                )
            )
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
    if settings.GEMINI_API_KEY:
        candidates.append(
            ProviderCandidate(
                provider_id="platform_gemini",
                label="Gemini 2.0 Flash (Platform)",
                model="gemini/gemini-2.0-flash",
                api_key=settings.GEMINI_API_KEY,
                rpm_limit=30,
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
    settings = get_settings()
    stealth_models = await _get_live_stealth_models(settings.OPENROUTER_API_KEY)
    candidates = build_candidates(byok_keys, dynamic_stealth_models=stealth_models)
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
            low_err = str(exc).lower()
            if "free-models-per-day" in low_err:
                for c in candidates:
                    if not c.is_byok and (c.model.endswith(":free") or c.model == "openrouter/openrouter/free"):
                        try:
                            await open_circuit(c.provider_id, ttl_seconds=300, reason="OpenRouter free daily limit reached")
                        except RuntimeError:
                            pass
            elif _is_retryable_provider_error(exc):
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
    settings = get_settings()
    stealth_models = await _get_live_stealth_models(settings.OPENROUTER_API_KEY)
    candidates = build_candidates(byok_keys, dynamic_stealth_models=stealth_models)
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
    snapshot.append(
        {
            "provider_id": "fallback_engine",
            "label": "Built-in Fallback Engine (Zero-Key)",
            "model": "deterministic-sdr-v1",
            "is_byok": False,
            "status": "HEALTHY",
            "retry_in_seconds": 0,
            "reason": None,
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


def _infer_company_name_from_text(raw_text: str, extracted_markdown: str) -> str:
    url_m = re.search(r"https?://(?:www\.)?([a-zA-Z0-9-]+)\.[a-zA-Z]{2,}", f"{raw_text} {extracted_markdown}")
    if url_m:
        return url_m.group(1).capitalize()
    for line in (extracted_markdown or raw_text or "").splitlines():
        clean = line.strip().lstrip("#").strip()
        if clean.lower().startswith("page:"):
            continue
        words = [w.strip(".,:;()[]{}") for w in clean.split() if len(w.strip(".,:;()[]{}")) >= 3]
        for w in words[:4]:
            if w[0].isupper() and w.lower() not in {"the", "for", "and", "our", "your", "this", "with", "help", "helps"}:
                return w
    return "Your Company"


def _fallback_analyze_context(extracted_markdown: str, raw_text: Optional[str]) -> Dict[str, Any]:
    combined = f"{raw_text or ''}\n{extracted_markdown or ''}".strip()
    low = combined.lower()
    company_name = _infer_company_name_from_text(raw_text or "", extracted_markdown or "")
    snippet = " ".join((raw_text or extracted_markdown or "").split())[:260]
    is_student_audience = any(k in low for k in ("student", "cs student", "college", "university", "roadmap", "quiz", "coding"))
    is_local_web = any(k in low for k in ("local brand", "local business", "website", "web service", "web design", "agency"))

    if is_student_audience:
        ind_chips = ["University CS Departments", "Student Coding Clubs (ACM/GDSC)", "Coding Bootcamps"]
        persona_chips = ["CS Club President", "Hackathon Organizer", "Department Chair"]
        pain_default = "Students struggle to bridge academic theory with structured, job-ready coding paths."
    elif is_local_web:
        ind_chips = ["Local Retail & Hospitality Brands", "Local Clinics & Service Studios", "B2B Local Agencies"]
        persona_chips = ["Founder / Owner", "Managing Director", "Marketing Lead"]
        pain_default = "Outdated websites hurt credibility, search visibility, and local customer bookings."
    else:
        ind_chips = ["B2B SaaS", "Digital Agencies", "Professional Services"]
        persona_chips = ["Founder / CEO", "Head of Growth", "VP of Operations"]
        pain_default = "Manual workflows slow down growth and waste team bandwidth."

    return {
        "business_summary": {
            "company_name": company_name,
            "product_summary": snippet or f"{company_name} helps target teams solve key workflow bottlenecks.",
            "pricing_model": "Custom / SaaS",
            "core_features": ["Core platform solution", "Guided onboarding", "Measurable outcomes"],
            "social_proof": [],
            "differentiators": ["Fast implementation", "Tailored to target audience"],
        },
        "detected_gaps": ["Target Industry", "Buyer Persona", "Desired CTA"],
        "cross_questions": [
            {
                "id": "q1",
                "field": "target_industry",
                "question": "Which organizations or industries should we target first?",
                "why_it_matters": "Focuses lead discovery on real buyer or partner domains.",
                "quick_chips": ind_chips,
                "suggested_answer": ind_chips[0],
            },
            {
                "id": "q2",
                "field": "buyer_persona",
                "question": "Who is the exact decision-maker or partner role we should email?",
                "why_it_matters": "Determines the voice, hook, and recipient title.",
                "quick_chips": persona_chips,
                "suggested_answer": persona_chips[0],
            },
            {
                "id": "q3",
                "field": "geography",
                "question": "Which regions or countries should we prioritize?",
                "why_it_matters": "Aligns timezone sending windows and regional discovery.",
                "quick_chips": ["United States", "India", "Worldwide"],
                "suggested_answer": "Worldwide" if is_student_audience else "United States",
            },
            {
                "id": "q4",
                "field": "pain_point",
                "question": "What urgent problem does your offer solve for them?",
                "why_it_matters": "Anchors the opening hook in real pain instead of hype.",
                "quick_chips": [pain_default],
                "suggested_answer": pain_default,
            },
            {
                "id": "q5",
                "field": "desired_cta",
                "question": "What low-friction call-to-action should close your email?",
                "why_it_matters": "Short yes/no CTAs lift cold reply rates.",
                "quick_chips": ["Open to a quick 10-min chat?", "Want me to share a 2-min overview?", "Worth sharing access for your members?"],
                "suggested_answer": "Worth a quick 10-minute look this week?",
            },
        ],
    }


def _fallback_synthesize_icp(
    business_summary: Dict[str, Any],
    extracted_markdown: str,
    qa_pairs: List[Dict[str, Any]],
) -> Dict[str, Any]:
    ans_map = {str(q.get("field") or "").lower(): str(q.get("answer") or "").strip() for q in qa_pairs}
    blob = " ".join([
        json.dumps(business_summary),
        extracted_markdown[:1500],
        " ".join(ans_map.values()),
    ]).lower()

    is_student = any(k in blob for k in ("cs student", "students", "student", "undergraduate", "learner"))
    is_local_web = any(k in blob for k in ("local brand", "local business", "website", "web service", "web design"))

    if is_student:
        audience_mode = "B2B2C_PARTNERS"
        industries = ["University Computer Science Departments", "Student Developer Clubs", "Coding Bootcamps"]
        personas = ["CS Club President", "Hackathon Organizer", "Department Chair"]
        search_kws = ["acm student chapter", "computer science club", "hackathon", "coding bootcamp"]
        excl_kws = ["online course marketplace", "mooc", "codecademy", "coursera", "khan academy", "udemy"]
    elif is_local_web:
        audience_mode = "B2B"
        industries = [ans_map.get("target_industry") or "Local Retail & Service Brands", "Local Studios & Agencies"]
        personas = [ans_map.get("buyer_persona") or "Founder", "Owner", "Marketing Lead"]
        search_kws = ["local brand", "small business", "studio", "agency"]
        excl_kws = []
    else:
        audience_mode = "B2B"
        industries = [ans_map.get("target_industry") or "B2B SaaS"]
        personas = [ans_map.get("buyer_persona") or "Founder", "Head of Growth"]
        search_kws = industries
        excl_kws = []

    geo_raw = ans_map.get("geography") or ("Worldwide" if is_student else "United States")
    geos = [g.strip() for g in geo_raw.split(",") if g.strip()] or ["United States"]
    value_prop = str(business_summary.get("product_summary") or f"{business_summary.get('company_name', 'We')} help teams solve key bottlenecks faster.")[:240]

    return {
        "audience_mode": audience_mode,
        "target_industries": industries,
        "company_size": {"min_employees": 5, "max_employees": 250, "label": "5-250 members/employees"},
        "geographies": geos,
        "buyer_personas": personas,
        "primary_pain_point": ans_map.get("pain_point") or "Manual bottlenecks slowing down results",
        "value_proposition": value_prop,
        "proof_points": business_summary.get("social_proof") or [],
        "messaging_angles": [{"angle_name": "Direct Value", "hook": value_prop}],
        "tone_of_voice": "Direct",
        "desired_cta": ans_map.get("desired_cta") or "Worth a quick 10-minute look?",
        "search_keywords": search_kws,
        "excluded_competitor_keywords": excl_kws,
    }


def _fallback_personalized_sequence(
    variables: Dict[str, Any],
    steps_spec: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    first = variables["first_name"] or "there"
    company = variables["company_name"] or "your team"
    summary = str(variables.get("company_summary") or "").strip().rstrip(".")
    signal = str(variables.get("hiring_signal") or variables.get("aeo_finding") or variables.get("signals") or "").strip()
    value_prop = str(variables.get("value_prop") or "streamline your workflow").strip().rstrip(".")
    pain = str(variables.get("pain_point") or "").strip().rstrip(".")
    cta = str(variables.get("cta") or "Worth a 10-minute chat next week?").strip()

    obs = signal if signal and signal.lower() != "growing online b2b team" else (summary[:160] if summary else f"what you are building at {company}")
    step1_subj = f"quick note for {company}"[:44]
    step1_body = (
        f"Hi {first},\n\n"
        f"Noticed {obs}. "
        + (f"Many teams run into {pain.lower()} at this stage. " if pain else "")
        + f"We built our solution so teams like {company} can {value_prop[0].lower() + value_prop[1:] if value_prop else 'move faster'}.\n\n"
        f"{cta}"
    )

    emails: List[Dict[str, Any]] = []
    for idx, st in enumerate(steps_spec or [{"step_number": 1, "reply_in_thread": False}]):
        num = int(st.get("step_number") or (idx + 1))
        if idx == 0:
            subj, body = step1_subj, step1_body
        elif idx == 1:
            subj = f"Re: {step1_subj}"
            body = f"Hi {first},\n\nWanted to bump this gently in case it got buried. Happy to send over a brief 2-minute breakdown tailored for {company}.\n\n{cta}"
        elif idx == 2:
            subj = f"Re: {step1_subj}"
            body = f"Hi {first},\n\nSharing one quick idea for {company}: {value_prop}. If improving this is on your radar this quarter, let me know and I will share details.\n\nBest"
        else:
            subj = f"Re: {step1_subj}"
            body = f"Hi {first},\n\nClosing the loop on my note for {company} so I do not clutter your inbox. Feel free to reply anytime if priorities shift.\n\nBest"
        emails.append({"step_number": num, "subject": subj, "body_text": body})
    return emails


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
    try:
        result = await complete_json(system, user, byok_keys=byok_keys, temperature=0.25, max_tokens=4096)
        data = result["data"]
        provider = result["provider_id"]
    except AllProvidersExhaustedError as exc:
        logger.warning("Using built-in fallback_engine for context analysis: %s", str(exc)[:180])
        data = _fallback_analyze_context(extracted_markdown, raw_text)
        provider = "fallback_engine"
    questions = data.get("cross_questions") or []
    # Enforce 4-7 targeted questions bound
    if len(questions) > 7:
        data["cross_questions"] = questions[:7]
    return {"result": data, "provider": provider}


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
    try:
        result = await complete_json(system, user, byok_keys=byok_keys, temperature=0.2, max_tokens=1800)
        return {"blueprint": result["data"], "provider": result["provider_id"]}
    except AllProvidersExhaustedError as exc:
        logger.warning("Using built-in fallback_engine for ICP synthesis: %s", str(exc)[:180])
        return {
            "blueprint": _fallback_synthesize_icp(business_summary, extracted_markdown, qa_pairs),
            "provider": "fallback_engine",
        }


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
    try:
        res = await complete_json(sys_prompt, user_prompt, byok_keys=byok_keys, temperature=0.45, max_tokens=1800)
        emails = res["data"].get("emails") or []
        provider = res["provider_id"]
    except AllProvidersExhaustedError as exc:
        logger.warning("Using built-in fallback_engine for email sequence: %s", str(exc)[:180])
        emails = _fallback_personalized_sequence(variables, steps_spec)
        provider = "fallback_engine"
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
    return {"emails": emails, "provider": provider}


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
    try:
        res = await complete_json(system, user, byok_keys=byok_keys, temperature=0.35, max_tokens=1000)
        return {
            "optimized_prompt": str(res["data"].get("optimized_prompt") or prompt_template).strip(),
            "rationale": str(res["data"].get("rationale") or "Tightened structure and personalization hooks.").strip(),
            "provider": res["provider_id"],
        }
    except AllProvidersExhaustedError:
        optimized = (
            "Write a direct, under-85-word plain-text email to {{first_name}} ({{job_title}}) at {{company_name}}.\n"
            "Open with a real observation from {{signals}} or {{company_summary}}, connect to {{pain_point}} "
            "and our value prop ({{value_prop}}), and close with a soft question: {{cta}}"
        )
        return {
            "optimized_prompt": optimized,
            "rationale": "Applied concise signal-first structure using built-in fallback optimizer.",
            "provider": "fallback_engine",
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
    clean_sub = inbound_subject or "Quick follow-up"
    default_subj = clean_sub if clean_sub.lower().startswith("re:") else f"Re: {clean_sub}"
    try:
        res = await complete_json(system, user, byok_keys=byok_keys, temperature=0.35, max_tokens=1000)
        subj = str(res["data"].get("subject") or "").strip() or default_subj
        return {
            "subject": subj,
            "body_text": str(res["data"].get("body_text") or "").strip(),
            "provider": res["provider_id"],
        }
    except AllProvidersExhaustedError:
        vp = str(icp_blueprint.get("value_proposition") or business_summary.get("product_summary") or "help your team").strip()
        cta = str(icp_blueprint.get("desired_cta") or "Happy to share a brief walkthrough or answer any questions.").strip()
        name = (prospect_name or "there").split()[0]
        return {
            "subject": default_subj,
            "body_text": f"Hi {name},\n\nThanks for getting back to me. To clarify, we help teams at {company_name or 'your company'} with {vp.rstrip('.')}.\n\n{cta}",
            "provider": "fallback_engine",
        }
