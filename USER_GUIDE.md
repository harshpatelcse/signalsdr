# SignalSDR — Short Overview, User Guide & Tech Stack

**Live App:** https://signalsdr.vercel.app  
**API Endpoint:** https://signalsdr-api.onrender.com (`/health`)  
**GitHub Repo:** https://github.com/harshpatelcse/signalsdr

---

## 1. What SignalSDR Does

**SignalSDR** is an autonomous B2B outbound AI Sales Development Representative (SDR) platform. From a single website link, text pitch, or document upload, it:

1. **Understands Your Business:** Crawls your website or reads uploaded `PDF` / `DOCX` / `TXT` / `MD` files.
2. **Refines Target Buyers:** Asks 4–7 sharp AI cross-questions (or auto-answers them in 1-Click Autopilot) to lock an **ICP Blueprint**.
3. **Finds Problem→Solution Leads:** Discovers companies matching the problem you solve, explains *why* each company fits, and verifies email domains via live DNS MX checks (or lets you import a CSV).
4. **Writes Personalized Email Sequences:** Generates custom Step-1 emails and threaded follow-ups (`+3d`, `+4d`, `+5d`) using your prompt template and variables (`{{first_name}}`, `{{company_name}}`, `{{company_summary}}`, `{{value_prop}}`, `{{cta}}`, `{{pain_point}}`), plus spam-word checks.
5. **Automates Multi-Inbox Sending & Safety:** Rotates outreach across connected mailboxes inside configured business hours, checks SPF/DKIM/DMARC, enforces one-click unsubscribe suppression, and stops follow-ups automatically on replies or bounces.

---

## 2. Quick User Guide (4 Steps)

1. **Sign Up / Log In**  
   Open https://signalsdr.vercel.app/signup (or `/login`) to access your workspace.

2. **Connect a Sender Email (`/inboxes`)**  
   - **Brevo (300/day Free — Recommended if using `@gmail.com` without 2FA):**  
     Select **`Brevo (300/day Free)`** (`smtp-relay.brevo.com`, Port **`2525`**, Send-Only Relay checked). Enter your verified sender email, Brevo SMTP Login (`...@smtp-brevo.com`), and Brevo SMTP Key (`xsmtpsib-...`), then click **Connect Email**.
   - **Other Free Options:** **`Resend (100/day Free)`** (`smtp.resend.com:465`), **`Zoho India (.in)` / `Zoho Global (.com)`**, **`Gmail`** (App Password or Google OAuth2 when configured), or **Custom SMTP**.
   - Enter any email address on your connected card and click **Send Test** to verify delivery.

3. **Run 1-Click Autopilot (`/dashboard`)**  
   - Pick **Website URL**, **Describe**, or **Upload File**.
   - Click **`Auto-Build & Run Everything`** to analyze your business, lock the ICP, find verified leads, write personalized drafts, and schedule the campaign automatically.
   - *(Want full control? Click **"Or let AI ask me questions step-by-step"** to open `/onboarding`.)*

4. **Customize, Launch & Monitor (`/campaigns/[id]`, `/leads`, `/replies`)**  
   - Edit your AI prompt variables, follow-up delays, or UTC sending window (`Start Hour`–`End Hour`).
   - Click **Launch Campaign** (or **Process Due Queue Now** on **Campaign Analytics** to dispatch due messages immediately).
   - View prospect fit reasons in `/leads` and inbound replies / opt-outs in `/replies` & `/settings`.

---

## 3. Tech Stack Used

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`apps/web`)** | Next.js 15 (`^15.2.0`, App Router, 36 routes), React 19, TypeScript (`^5.7.2`), Tailwind CSS v4, Radix UI, Framer Motion (`^12.0.0`), Lucide Icons, PostHog (`posthog-js`) |
| **Backend API (`apps/api`)** | FastAPI (`>=0.115.0`), Uvicorn, Pydantic v2 (`pydantic-settings`), `asyncpg`, `SQLAlchemy`, PyJWT, `bcrypt`, `cryptography` (AES-256-GCM credential vault) |
| **AI & Document Parsing** | OpenRouter free/stealth models (`stealth/tinsel-alpha`, `openrouter/free`, `nvidia/nemotron-*`) via `httpx` + `json-repair` (+ optional BYOK via `litellm`), `beautifulsoup4`, `html2text`, `pypdf`, `python-docx` |
| **Email, DNS & Queues** | `aiosmtplib`, `aioimaplib`, `dnspython`, Gmail REST OAuth2 API, Brevo/Resend/Zoho/Custom SMTP, ARQ (`>=0.26.1`) across 4 queues (`q_realtime`, `q_enrichment`, `q_llm_batch`, `q_mail_io`) |
| **Cloud Infrastructure (Free Tier)** | **Vercel** (Frontend), **Render** (API + embedded ARQ workers), **Neon** (PostgreSQL 16), **Upstash** (TLS Redis), **GitHub Actions** (CI + `/health` keepalive cron every 10m) |
