from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncGenerator
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

import asyncpg

from app.core.config import get_settings

_pool: asyncpg.Pool | None = None


def _normalize_asyncpg_dsn(raw_url: str) -> tuple[str, dict]:
    dsn = raw_url.replace("postgresql+asyncpg://", "postgresql://")
    parsed = urlparse(dsn)
    qs = parse_qs(parsed.query)
    pool_kwargs: dict = {}

    if "sslmode" in qs:
        mode = qs.pop("sslmode")[0].lower()
        if mode in ("require", "verify-ca", "verify-full"):
            pool_kwargs["ssl"] = "require"
    # Strip libpq-only query params not supported by asyncpg
    qs.pop("channel_binding", None)

    clean_query = urlencode(qs, doseq=True)
    clean_dsn = urlunparse(parsed._replace(query=clean_query))
    return clean_dsn, pool_kwargs


async def init_db_pool() -> asyncpg.Pool:
    global _pool
    if _pool is not None:
        return _pool

    settings = get_settings()
    dsn, pool_kwargs = _normalize_asyncpg_dsn(settings.DATABASE_URL)
    # statement_cache_size=0 ensures seamless compatibility with PgBouncer transaction pooling
    _pool = await asyncpg.create_pool(
        dsn=dsn,
        min_size=1,
        max_size=15,
        statement_cache_size=0,
        command_timeout=60,
        **pool_kwargs,
    )
    try:
        async with _pool.acquire() as conn:
            await conn.execute(
                "ALTER TABLE IF EXISTS outreach_emails ALTER COLUMN email_account_id DROP NOT NULL"
            )
    except Exception:
        pass
    return _pool


async def close_db_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> asyncpg.Pool:
    if _pool is None:
        raise RuntimeError("Database pool is not initialized")
    return _pool


@asynccontextmanager
async def get_db_connection(workspace_id: str | None = None) -> AsyncGenerator[asyncpg.Connection, None]:
    pool = get_pool()
    async with pool.acquire() as conn:
        if workspace_id:
            async with conn.transaction():
                await conn.execute(
                    "SELECT set_config('app.current_workspace_id', $1, true)",
                    str(workspace_id),
                )
                yield conn
        else:
            yield conn


async def apply_migrations_if_needed(migrations_path: str) -> None:
    from pathlib import Path

    pool = get_pool()
    target = Path(migrations_path)
    sql_files = sorted(target.glob("*.sql")) if target.is_dir() else [target]
    async with pool.acquire() as conn:
        for sql_file in sql_files:
            with open(sql_file, "r", encoding="utf-8") as f:
                sql = f.read()
            if sql.strip():
                await conn.execute(sql)
