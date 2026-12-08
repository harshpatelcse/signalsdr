from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SignalSDR API"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Database & Redis
    DATABASE_URL: str = "postgresql+asyncpg://aisdr:aisdr_local_dev@localhost:5432/aisdr"
    REDIS_URL: str = "redis://localhost:6379/0"

    # Security
    APP_SECRET_KEY: str = "dev_only_replace_with_32_byte_secret_key_change_in_prod"
    CREDENTIAL_ENCRYPTION_KEY: str = "dev_only_replace_with_32_byte_aes256_key_change_in_prod"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7

    # Optional Supabase JWT support
    SUPABASE_URL: str = ""
    SUPABASE_JWT_SECRET: str = ""

    # URLs & CORS
    FRONTEND_URL: str = "http://localhost:3000"
    API_BASE_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    CORS_ORIGIN_REGEX: str = r"^https://.*\.vercel\.app$"

    # Free-Tier LLM Waterfall
    GEMINI_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_STEALTH_MODEL: str = ""
    CLOUDFLARE_AI_API_TOKEN: str = ""
    CLOUDFLARE_ACCOUNT_ID: str = ""

    # Optional Free-Tier Lead APIs
    APOLLO_API_KEY: str = ""
    HUNTER_API_KEY: str = ""
    DATAGMA_API_KEY: str = ""
    CUFINDER_API_KEY: str = ""

    # Google Gmail OAuth2 (1-Click Connect without App Password)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_OAUTH_REDIRECT_URI: str = ""

    # Microsoft 365 / Outlook Graph OAuth2
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_OAUTH_REDIRECT_URI: str = ""
    MICROSOFT_TENANT_ID: str = "common"

    # Concurrency & Safety Controls
    ENABLE_EMBEDDED_WORKERS: bool = False
    ENABLE_RATE_LIMITING: bool = True
    MAX_BROWSER_PAGES: int = 4
    IMAP_POLL_INTERVAL_SECONDS: int = 300
    MAIL_DISPATCH_INTERVAL_SECONDS: int = 60
    DEFAULT_DAILY_SEND_CAP: int = 30
    BOUNCE_AUTO_PAUSE_THRESHOLD: float = 0.05
    MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024  # 10 MB

    # Optional Transactional System SMTP (used as fallback for password-reset emails)
    SYSTEM_SMTP_HOST: str = ""
    SYSTEM_SMTP_PORT: int = 587
    SYSTEM_SMTP_USER: str = ""
    SYSTEM_SMTP_PASSWORD: str = ""
    SYSTEM_FROM_EMAIL: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
