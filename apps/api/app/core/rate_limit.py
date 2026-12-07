from __future__ import annotations

import time
from collections import defaultdict
from typing import Dict, Optional, Tuple

from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import get_settings
from app.core.redis_client import get_redis

_MEM_BUCKETS: Dict[str, Tuple[int, float]] = defaultdict(lambda: (0, 0.0))

RATE_RULES: Tuple[Tuple[str, str, str, int, int], ...] = (
    ("POST", "/auth/login", "auth_login", 12, 60),
    ("POST", "/auth/register", "auth_register", 10, 60),
    ("POST", "/auth/forgot-password", "auth_reset", 8, 60),
    ("POST", "/auth/reset-password", "auth_reset", 8, 60),
    ("POST", "/autopilot", "ai_heavy", 12, 60),
    ("POST", "/leads/discover", "ai_heavy", 15, 60),
    ("POST", "/generate-drafts", "ai_heavy", 15, 60),
    ("POST", "/optimize-prompt", "ai_heavy", 20, 60),
    ("POST", "/context/ingest", "ai_heavy", 15, 60),
    ("GET", "/inboxes/public/dns-check", "dns_public", 30, 60),
    ("POST", "/webhooks/email-events", "webhook", 120, 60),
)


def match_rate_limit_rule(method: str, path: str) -> Optional[Tuple[str, int, int]]:
    m = method.upper()
    for rule_method, needle, scope, limit, window in RATE_RULES:
        if m == rule_method and needle in path:
            return scope, limit, window
    return None


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for") or ""
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


async def check_rate_limit(scope: str, key_id: str, limit: int, window_seconds: int) -> Tuple[bool, int, int]:
    """
    Returns (allowed, remaining, retry_after_seconds).
    Uses Redis INCR+EXPIRE when connected and falls back cleanly to a bounded in-memory bucket.
    """
    bucket = int(time.time() // window_seconds)
    reset_in = max(1, int(window_seconds - (time.time() % window_seconds)))
    redis_key = f"rl:{scope}:{key_id}:{bucket}"

    try:
        r = get_redis()
        count = int(await r.incr(redis_key))
        if count == 1:
            await r.expire(redis_key, window_seconds + 5)
        remaining = max(0, limit - count)
        return count <= limit, remaining, reset_in
    except Exception:
        pass

    now = time.time()
    if len(_MEM_BUCKETS) > 5000:
        stale = [k for k, (_, exp) in _MEM_BUCKETS.items() if exp <= now]
        for k in stale:
            _MEM_BUCKETS.pop(k, None)

    count, exp = _MEM_BUCKETS[redis_key]
    if exp <= now:
        count = 0
        exp = now + window_seconds
    count += 1
    _MEM_BUCKETS[redis_key] = (count, exp)
    remaining = max(0, limit - count)
    return count <= limit, remaining, max(1, int(exp - now))


async def rate_limit_middleware(request: Request, call_next):
    cfg = get_settings()
    if not cfg.ENABLE_RATE_LIMITING or request.method == "OPTIONS":
        return await call_next(request)

    rule = match_rate_limit_rule(request.method, request.url.path)
    if not rule:
        return await call_next(request)

    scope, limit, window = rule
    ip = _client_ip(request)
    allowed, remaining, retry_after = await check_rate_limit(scope, ip, limit, window)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={"detail": f"Rate limit exceeded for {scope}. Please retry in {retry_after}s."},
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(limit),
                "X-RateLimit-Remaining": "0",
            },
        )

    response = await call_next(request)
    response.headers["X-RateLimit-Limit"] = str(limit)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return response
