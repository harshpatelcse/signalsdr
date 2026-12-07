from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import redis.asyncio as aioredis
from arq import create_pool
from arq.connections import ArqRedis, RedisSettings

from app.core.config import get_settings

_redis_client: Optional[aioredis.Redis] = None
_arq_pool: Optional[ArqRedis] = None

RELEASE_LOCK_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""


async def init_redis() -> aioredis.Redis:
    global _redis_client, _arq_pool
    settings = get_settings()
    if _redis_client is None:
        _redis_client = aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
        )
    if _arq_pool is None:
        _arq_pool = await create_pool(RedisSettings.from_dsn(settings.REDIS_URL))
    return _redis_client


async def close_redis() -> None:
    global _redis_client, _arq_pool
    if _arq_pool is not None:
        await _arq_pool.close()
        _arq_pool = None
    if _redis_client is not None:
        await _redis_client.close()
        _redis_client = None


def get_redis() -> aioredis.Redis:
    if _redis_client is None:
        raise RuntimeError("Redis client is not initialized")
    return _redis_client


def get_arq_pool() -> ArqRedis:
    if _arq_pool is None:
        raise RuntimeError("ARQ pool is not initialized")
    return _arq_pool


async def acquire_inbox_lock(inbox_id: str, ttl_seconds: int = 240) -> Optional[str]:
    """Acquires distributed SET lock:inbox:{inbox_id} NX EX 240 to prevent concurrent duplicate sends."""
    r = get_redis()
    token = uuid.uuid4().hex
    ok = await r.set(f"lock:inbox:{inbox_id}", token, nx=True, ex=ttl_seconds)
    return token if ok else None


async def release_inbox_lock(inbox_id: str, token: str) -> None:
    r = get_redis()
    await r.eval(RELEASE_LOCK_LUA, 1, f"lock:inbox:{inbox_id}", token)


async def get_daily_sent_count(inbox_id: str, dt: Optional[datetime] = None) -> int:
    r = get_redis()
    day_str = (dt or datetime.now(timezone.utc)).strftime("%Y-%m-%d")
    val = await r.get(f"sent:{inbox_id}:{day_str}")
    return int(val) if val else 0


async def increment_daily_sent_count(inbox_id: str, dt: Optional[datetime] = None) -> int:
    """Atomically tracks per-inbox daily sends with 48-hour TTL."""
    r = get_redis()
    day_str = (dt or datetime.now(timezone.utc)).strftime("%Y-%m-%d")
    key = f"sent:{inbox_id}:{day_str}"
    count = await r.incr(key)
    await r.expire(key, 60 * 60 * 48)
    return int(count)


async def is_circuit_open(provider: str) -> bool:
    r = get_redis()
    return bool(await r.get(f"cb:{provider}:open"))


async def open_circuit(provider: str, ttl_seconds: int = 60, reason: str = "rate_limit") -> None:
    r = get_redis()
    await r.set(f"cb:{provider}:open", reason, ex=ttl_seconds)


async def close_circuit(provider: str) -> None:
    r = get_redis()
    await r.delete(f"cb:{provider}:open")


async def get_circuit_states(providers: list[str]) -> Dict[str, Dict[str, Any]]:
    r = get_redis()
    states: Dict[str, Dict[str, Any]] = {}
    for p in providers:
        key = f"cb:{p}:open"
        val = await r.get(key)
        ttl = await r.ttl(key) if val else 0
        states[p] = {
            "open": bool(val),
            "reason": val or None,
            "retry_in_seconds": max(int(ttl), 0),
        }
    return states


async def try_acquire_provider_slot(provider: str, rpm_limit: int = 25) -> bool:
    """Simple fixed-window per-minute token bucket in Redis for q_llm_batch throttling."""
    r = get_redis()
    minute_bucket = datetime.now(timezone.utc).strftime("%Y%m%d%H%M")
    key = f"tb:{provider}:{minute_bucket}"
    current = await r.incr(key)
    if current == 1:
        await r.expire(key, 70)
    return int(current) <= rpm_limit
