from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import apply_migrations_if_needed, close_db_pool, get_pool, init_db_pool
from app.core.redis_client import close_redis, get_redis, init_redis
from app.routers import auth, campaigns, context, inboxes, leads, replies, settings as settings_router, webhooks


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db_pool()
    migrations_path = Path(__file__).resolve().parent.parent / "migrations" / "001_initial_schema.sql"
    if migrations_path.exists():
        await apply_migrations_if_needed(str(migrations_path))
    try:
        await init_redis()
    except Exception:
        # Allow API startup even if Redis is temporarily unavailable; health endpoint reports status
        pass
    yield
    await close_redis()
    await close_db_pool()


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title=cfg.APP_NAME,
        version="1.0.0",
        description="All-in-One Autonomous B2B AI SDR Platform API",
        lifespan=lifespan,
    )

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
    app.include_router(webhooks.router, prefix=cfg.API_V1_PREFIX)

    @app.get("/health", tags=["Health"])
    async def health():
        db_ok = False
        redis_ok = False
        try:
            pool = get_pool()
            async with pool.acquire() as conn:
                await conn.fetchval("SELECT 1")
            db_ok = True
        except Exception:
            pass
        try:
            r = get_redis()
            await r.ping()
            redis_ok = True
        except Exception:
            pass
        return {
            "status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "unreachable",
            "redis": "connected" if redis_ok else "unreachable",
        }

    return app


app = create_app()
