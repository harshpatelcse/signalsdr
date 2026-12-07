from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.database import apply_migrations_if_needed, close_db_pool, get_pool, init_db_pool
from app.core.rate_limit import rate_limit_middleware
from app.core.redis_client import close_redis, get_redis, init_redis
from app.routers import auth, campaigns, context, inboxes, leads, replies, settings as settings_router, tools, webhooks
from app.workers.embedded import start_embedded_workers, stop_embedded_workers


async def _render_keepalive_loop(public_url: str, interval_seconds: int = 480) -> None:
    """Secondary Render self-ping loop toward public ingress when RENDER_EXTERNAL_URL is set."""
    ping_target = f"{public_url.rstrip('/')}/ping"
    async with httpx.AsyncClient(timeout=15.0) as client:
        while True:
            await asyncio.sleep(interval_seconds)
            try:
                await client.get(ping_target)
            except Exception:
                pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    cfg = get_settings()
    await init_db_pool()
    migrations_dir = Path(__file__).resolve().parent.parent / "migrations"
    if migrations_dir.exists():
        await apply_migrations_if_needed(str(migrations_dir))
    redis_ok = False
    try:
        await init_redis()
        redis_ok = True
    except Exception:
        # Allow API startup even if Redis is temporarily unavailable; health endpoint reports status
        pass

    workers, worker_tasks = ([], [])
    if cfg.ENABLE_EMBEDDED_WORKERS and redis_ok:
        workers, worker_tasks = await start_embedded_workers()

    keepalive_task = None
    render_url = (os.getenv("RENDER_EXTERNAL_URL") or "").strip()
    if render_url.startswith("http"):
        keepalive_task = asyncio.create_task(_render_keepalive_loop(render_url), name="render_keepalive")

    yield

    if keepalive_task is not None:
        keepalive_task.cancel()
        try:
            await keepalive_task
        except asyncio.CancelledError:
            pass
    if worker_tasks:
        await stop_embedded_workers(workers, worker_tasks)
    await close_redis()
    await close_db_pool()


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title=cfg.APP_NAME,
        version="1.0.6",
        description="All-in-One Autonomous B2B AI SDR Platform API",
        lifespan=lifespan,
    )

    app.middleware("http")(rate_limit_middleware)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_origin_regex=cfg.CORS_ORIGIN_REGEX or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(context.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(inboxes.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(campaigns.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(leads.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(replies.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(settings_router.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(tools.router, prefix=cfg.API_V1_PREFIX)
    app.include_router(webhooks.router, prefix=cfg.API_V1_PREFIX)

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        return JSONResponse(
            status_code=500,
            content={"detail": f"Internal error ({type(exc).__name__}): {str(exc)[:200]}"},
        )

    @app.get("/ping", tags=["Health"])
    async def ping():
        return {"status": "ok", "pong": True}

    @app.get("/health", tags=["Health"])
    async def health():
        db_ok = False
        redis_ok = False

        async def _check_db() -> None:
            nonlocal db_ok
            pool = get_pool()
            async with pool.acquire() as conn:
                await conn.fetchval("SELECT 1")
            db_ok = True

        async def _check_redis() -> None:
            nonlocal redis_ok
            r = get_redis()
            await r.ping()
            redis_ok = True

        try:
            await asyncio.wait_for(_check_db(), timeout=1.5)
        except Exception:
            pass
        try:
            await asyncio.wait_for(_check_redis(), timeout=1.5)
        except Exception:
            pass
        return {
            "status": "ok",
            "database": "connected" if db_ok else "busy",
            "redis": "connected" if redis_ok else "busy",
        }

    return app


app = create_app()
