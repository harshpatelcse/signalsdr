# SignalSDR — All-in-One Autonomous B2B AI SDR Platform

End-to-end autonomous B2B outbound engine built with a **Maximum-Free / Open-Source First** architecture.

## Stack
- **Frontend (`apps/web`)**: Next.js 15 (App Router, TypeScript), Tailwind CSS v4, Radix UI primitives, Lucide icons, Framer Motion, PostHog analytics.
- **Backend (`apps/api`)**: FastAPI (Python 3.12+), `asyncpg` (PgBouncer-compatible), `cryptography` (AES-256-GCM vault), `PyJWT` + `bcrypt`, `LiteLLM` multi-provider waterfall (Gemini -> Groq -> OpenRouter -> Cloudflare Workers AI + User BYOK).
- **Async Queues (`apps/api/app/workers`)**: 4 isolated ARQ + Redis queues (`q_realtime`, `q_enrichment`, `q_llm_batch`, `q_mail_io`).
- **Database & Cache**: PostgreSQL 16 (`pgvector/pgvector:pg16`) with multi-tenant RLS + partial scheduler index `idx_due_emails` + Redis 7.

## Quick Start (Local Development)

1. **Copy environment template**:
   ```bash
   cp .env.example .env
   ```
   Fill in `APP_SECRET_KEY`, `CREDENTIAL_ENCRYPTION_KEY`, and at least one free-tier LLM key (`GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY`)—or add BYOK keys directly inside **Settings & BYOK** in the app.

2. **Start infrastructure & API workers with Docker Compose**:
   ```bash
   docker compose up -d
   ```

3. **Run the Next.js frontend**:
   ```bash
   pnpm install
   pnpm dev:web
   ```
   Open `http://localhost:3000`.
