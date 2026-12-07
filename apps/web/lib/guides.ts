export type GuideCategory = "Product" | "Workspace" | "Legal";
export type GuideAccent = "vermilion" | "ultramarine" | "marigold" | "mint";

export interface GuideStep {
  num: string;
  title: string;
  description: string;
  checklist: string[];
  codeBlock?: {
    label: string;
    language: string;
    content: string;
  };
  tip?: string;
}

export interface GuideItem {
  slug: string;
  title: string;
  shortTitle: string;
  category: GuideCategory;
  accent: GuideAccent;
  readTime: string;
  pageHref: string;
  pageLabel: string;
  workspaceHref: string;
  workspaceLabel: string;
  summary: string;
  prerequisites: string[];
  steps: GuideStep[];
  bestPractices: Array<{ title: string; detail: string }>;
  troubleshooting: Array<{ issue: string; fix: string }>;
  faqs: Array<{ q: string; a: string }>;
}

export const GUIDES: GuideItem[] = [
  {
    slug: "how-it-works",
    title: "Autonomous Pipeline & 1-Click Autopilot Guide",
    shortTitle: "Pipeline & Autopilot",
    category: "Product",
    accent: "vermilion",
    readTime: "6 min guide",
    pageHref: "/how-it-works",
    pageLabel: "View How It Works Page",
    workspaceHref: "/dashboard",
    workspaceLabel: "Open 1-Click Autopilot",
    summary:
      "Walk through every stage of the SignalSDR outbound engine—from ingesting a website URL or pitch deck to locking your ICP, verifying prospect emails, drafting hyper-personalized sequences, and stopping automatically on reply.",
    prerequisites: [
      "A SignalSDR workspace account (/signup)",
      "At least one website URL, pitch paragraph, or PDF/DOCX deck (max 10 MB)",
      "At least one active LLM key (Gemini, Groq, OpenRouter, or platform waterfall)",
      "One connected sending inbox (Brevo, Resend, Google OAuth, Zoho, or custom SMTP) before live launch",
    ],
    steps: [
      {
        num: "01",
        title: "Ingest Your Business Context",
        description:
          "Drop your website URL, paste a plain-text summary, or upload sales decks in the 1-Click Autopilot dashboard or Context Ingestion studio.",
        checklist: [
          "Provide a clean canonical URL (e.g. https://acmecloud.io) so the scraper extracts positioning, pricing signals, and proof points.",
          "Optionally paste niche differentiators or case studies not visible on your homepage.",
          "Upload PDF/DOCX files under 10 MB if you sell a technical or multi-product offer.",
        ],
        codeBlock: {
          label: "Recommended Context Pitch Input",
          language: "text",
          content:
            "Product: SignalSDR — Autonomous B2B outbound engine for seed-to-Series B SaaS teams.\nCore Outcome: Replace 4 disconnected tools and protect main domain reputation via subdomain rotation.\nProof: Setup in <10 minutes with MX/SMTP verification and automatic stop-on-reply.",
        },
        tip: "If you launch from the homepage hero URL bar, SignalSDR carries your URL directly into /onboarding right after signup.",
      },
      {
        num: "02",
        title: "Lock Your Ideal Customer Profile (ICP)",
        description:
          "SignalSDR generates 5 targeted cross-questions to eliminate vague targeting before a single prospect is queried or email drafted.",
        checklist: [
          "Review the suggested quick chips for decision-maker titles, company headcount, and geographies.",
          "Confirm the primary buyer pain point and single low-friction CTA.",
          "Click Lock ICP Blueprint so downstream lead discovery and prompts stay grounded.",
        ],
      },
      {
        num: "03",
        title: "Discover & Verify B2B Prospects",
        description:
          "Translate your locked ICP into prospect lists using automated discovery, seed domains, or CSV upload—then run dnspython MX lookup and SMTP RCPT verification.",
        checklist: [
          "Add optional seed domains or upload an existing CSV (email column required; first_name, company_name, job_title auto-mapped).",
          "Inspect verification statuses: VALID, CATCH_ALL, INVALID, or UNREACHABLE.",
          "Ensure disposable domains and Global Suppression List entries are filtered out automatically.",
        ],
      },
      {
        num: "04",
        title: "Review Drafts & Configure Sequence Steps",
        description:
          "Inspect AI-generated plain-text drafts tailored per company via micro-enrichment, and verify your Day 1, Day 4, and Day 8 step delays.",
        checklist: [
          "Keep email bodies concise (under 95 words) with plain-text formatting for Primary Inbox placement.",
          "Confirm follow-up steps have reply_in_thread enabled so they thread under the original Message-ID.",
          "Set business-hour sending windows (e.g. Mon–Fri, 09:00–17:00) matching your buyer timezone.",
        ],
      },
      {
        num: "05",
        title: "Rotate Subdomain Inboxes & Stop on Reply",
        description:
          "Assign multiple verified subdomain inboxes for round-robin sending. When a prospect replies, cursor-based IMAP or Gmail API sync cancels all queued follow-ups instantly.",
        checklist: [
          "Assign at least 2 subdomain inboxes (e.g. alex@trycompany.com and alex@getcompany.com) with 20–30/day caps.",
          "Monitor Unified Reply Inbox for REPLY, OOO, UNSUBSCRIBE, and BOUNCE classifications.",
          "Note that OOO auto-responders do not kill valid sequences, while genuine REPLY and UNSUBSCRIBE immediately halt queued steps.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Use Guided Mode for New Messaging",
        detail:
          "Run the step-by-step Onboarding + Campaign Studio flow on your first campaign so you can inspect the locked ICP JSON and edit sample drafts before scaling with 1-Click Autopilot.",
      },
      {
        title: "Separate Research from Sending",
        detail:
          "Test prompts against 5 verified leads first. Once replies confirm resonance, scale daily inbox volume across additional subdomains.",
      },
    ],
    troubleshooting: [
      {
        issue: "Context ingestion fails with LLM provider error",
        fix: "Open Settings (/settings), verify at least one Gemini, Groq, or OpenRouter key is saved in the BYOK vault, and click Reset on LLM Circuit Breakers if a free tier rate-limited.",
      },
      {
        issue: "Autopilot drafts created but emails stay queued",
        fix: "Confirm at least one ACTIVE inbox is connected in /inboxes and assigned to the campaign, and verify the campaign schedule window covers the current day/hour.",
      },
    ],
    faqs: [
      {
        q: "Can I pause an active autonomous campaign midway?",
        a: "Yes. Inside /campaigns/[id], you can pause the campaign or pause an individual sending inbox at any time without losing lead history or reply logs.",
      },
      {
        q: "Does 1-Click Autopilot override my custom prompts?",
        a: "No. 1-Click Autopilot creates a standard campaign record that you can open and customize inside Campaign Studio anytime.",
      },
    ],
  },
  {
    slug: "prompt-studio",
    title: "Custom AI Prompt Studio & Dynamic Variables Guide",
    shortTitle: "Prompt Studio Guide",
    category: "Product",
    accent: "ultramarine",
    readTime: "7 min guide",
    pageHref: "/prompt-studio",
    pageLabel: "View Prompt Studio Page",
    workspaceHref: "/campaigns",
    workspaceLabel: "Open Campaign Studio",
    summary:
      "Master system instructions, user prompt templates, and dynamic prospect variables in SignalSDR so every outbound email reads like a 1-to-1 human note instead of a mail-merge template.",
    prerequisites: [
      "A locked ICP Blueprint in your workspace",
      "An active campaign created in /campaigns",
      "At least 3–5 verified or CSV-imported leads with company websites for live draft previewing",
    ],
    steps: [
      {
        num: "01",
        title: "Separate System Rules from Email Structure",
        description:
          "Use the System Prompt to enforce global style constraints (plain text, word ceiling, banned spam phrases) and the Custom Prompt Template for message structure.",
        checklist: [
          "Ban generic openers like 'Hope this email finds you well' or 'I wanted to reach out'.",
          "Enforce a strict 65–95 word count ceiling.",
          "Prohibit HTML styling, bullet lists of 5+ items, and pushy calendar links in Step 1.",
        ],
        codeBlock: {
          label: "Recommended System Prompt",
          language: "text",
          content:
            "You are a concise B2B founder writing plain-text cold emails.\nRules:\n1. Maximum 85 words. Short 1-2 sentence paragraphs.\n2. Never use 'Hope you are well', 'synergy', 'revolutionary', or exclamation marks.\n3. Ground line 1 in a concrete fact from company_summary.\n4. End with one low-friction question CTA.",
        },
      },
      {
        num: "02",
        title: "Inject Verified Dynamic Variables",
        description:
          "Click any variable pill inside Campaign Studio to insert placeholders that resolve per prospect during batch generation.",
        checklist: [
          "{{first_name}} — Prospect's first name with safe fallback if missing.",
          "{{company_name}} & {{job_title}} — Tailors authority and role framing.",
          "{{company_summary}} — Micro-enriched summary scraped directly from the prospect's site.",
          "{{value_prop}}, {{pain_point}}, and {{cta}} — Derived from your locked ICP Blueprint.",
        ],
        codeBlock: {
          label: "High-Reply Step 1 User Prompt",
          language: "text",
          content:
            "Write a short cold email to {{first_name}} ({{job_title}} at {{company_name}}).\nObservation hook: reference {{company_summary}}.\nConnect that observation to {{pain_point}} and explain {{value_prop}} in 1 crisp sentence.\nClose with {{cta}}.",
        },
      },
      {
        num: "03",
        title: "Design Multi-Step Follow-Up Prompts",
        description:
          "Configure sequence_steps with non-repetitive angles for Day 1, Day 4, and Day 8 instead of 'just bumping this'.",
        checklist: [
          "Step 1 (Day 0): Personalized observation + problem + soft question CTA.",
          "Step 2 (Day 4, reply_in_thread: true): Specific operational metric, benchmark, or micro case study.",
          "Step 3 (Day 8, reply_in_thread: true): Polite breakup note giving them an easy out.",
        ],
        tip: "Keep reply_in_thread enabled on Steps 2 and 3 so SignalSDR automatically preserves In-Reply-To and References headers from the exact same sticky sender inbox.",
      },
      {
        num: "04",
        title: "Generate, Inspect & Regenerate Drafts",
        description:
          "Preview generated drafts for 5 leads before launching. Tweak prompt wording and regenerate until every output sounds natural.",
        checklist: [
          "Save your prompt changes before clicking Generate Drafts.",
          "Verify that {{company_summary}} never reads awkwardly when a prospect site has minimal copy.",
          "Check word count and spam-trigger indicators on every preview card.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "One Idea Per Email",
        detail:
          "Cold buyers skim on mobile in 4 seconds. Reference one company trigger, state one concrete outcome, and ask one yes/no or open question.",
      },
      {
        title: "Use Plain-Text Subject Lines",
        detail:
          "Lowercase 2–4 word internal-style subjects (e.g. 'outbound ramp at {{company_name}}') outperform capitalized marketing headlines.",
      },
    ],
    troubleshooting: [
      {
        issue: "Generated drafts ignore word limits or include placeholders literally",
        fix: "Ensure variable braces use exact double curly syntax like {{first_name}} and avoid nested braces. Move strict formatting constraints into the System Prompt.",
      },
      {
        issue: "Prospect personalization feels generic",
        fix: "Confirm the lead record has a valid company_website URL and re-run enrichment before regenerating drafts.",
      },
    ],
    faqs: [
      {
        q: "Can I edit an individual lead's AI draft manually?",
        a: "Yes. You can inspect and modify generated drafts in Campaign Studio or regenerate specific drafts after updating your prompt.",
      },
      {
        q: "Which LLM models execute my custom prompts?",
        a: "SignalSDR routes through your configured BYOK key first (Groq, OpenRouter, OpenAI, Anthropic, or Gemini) and falls back cleanly across the free LLM waterfall.",
      },
    ],
  },
  {
    slug: "deliverability",
    title: "Primary-Inbox Deliverability, Warmup & Bounce Guardrails Guide",
    shortTitle: "Deliverability Guide",
    category: "Product",
    accent: "mint",
    readTime: "8 min guide",
    pageHref: "/deliverability",
    pageLabel: "View Deliverability Page",
    workspaceHref: "/inboxes",
    workspaceLabel: "Open Connected Inboxes",
    summary:
      "Protect your primary company domain and land consistently in the Primary Inbox using subdomain isolation, strict SPF/DKIM/DMARC verification, human jitter, daily caps, sticky threading, and automatic bounce circuit breakers.",
    prerequisites: [
      "Secondary/lookalike domains or subdomains dedicated to outbound (never your root corporate domain)",
      "Access to your DNS provider (Cloudflare, Route 53, Namecheap, GoDaddy)",
      "Connected sender inboxes in /inboxes",
    ],
    steps: [
      {
        num: "01",
        title: "Isolate Sending on Lookalike Subdomains",
        description:
          "Never run cold outreach from your primary website domain (e.g. @acme.com). Register lookalike domains or subdomains strictly for outbound.",
        checklist: [
          "Use patterns like tryacme.com, getacme.com, or meetacme.com.",
          "Point the lookalike domain via 301 redirect to your main website so curious prospects who check the URL land safely.",
          "Connect 2–3 inboxes across separate subdomains rather than pushing 100 emails/day through one inbox.",
        ],
      },
      {
        num: "02",
        title: "Pass SPF, DKIM & DMARC Mandatory Checks",
        description:
          "SignalSDR runs live dnspython TXT checks on SPF, _dmarc, and common DKIM selectors (default, google, selector1, zoho, k1, etc.) when an inbox connects.",
        checklist: [
          "Ensure exactly one v=spf1 record exists ending with ~all or -all.",
          "Publish your provider's DKIM TXT key under selector._domainkey.",
          "Set a valid _dmarc TXT record (v=DMARC1; p=quarantine; or p=reject;).",
        ],
        codeBlock: {
          label: "Baseline DNS Posture Example",
          language: "dns",
          content:
            "TXT  @               \"v=spf1 include:_spf.google.com ~all\"\nTXT  google._domainkey \"v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0B...\"\nTXT  _dmarc          \"v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc@tryacme.com\"",
        },
      },
      {
        num: "03",
        title: "Ramp Daily Caps & Human-Like Jitter",
        description:
          "Configure conservative per-inbox daily limits and minimum inter-send gaps in /inboxes so burst patterns never trigger spam filters.",
        checklist: [
          "Week 1–2 warmup: start at 10–15 emails/day with min_gap_seconds set to 420–600s.",
          "Established inbox steady state: 20–30 emails/day per inbox with min_gap_seconds >= 300s.",
          "Enable round-robin rotation across multiple inboxes inside Campaign Studio.",
        ],
      },
      {
        num: "04",
        title: "Rely on Bounce Auto-Pause & Sticky Threading",
        description:
          "SignalSDR automatically calculates bounce rates per inbox and pauses sending if bounces cross 5%, while sticky sender locks follow-ups to the original sender inbox.",
        checklist: [
          "Always verify lead lists (MX + SMTP probe) before launching to keep bounces near 0%.",
          "Never delete or swap out an inbox mid-sequence while follow-ups are queued—sticky threading uses that inbox's Message-ID.",
          "Monitor bounce rate badges directly inside /inboxes and campaign metrics.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Skip Open/Click Tracking Pixels",
        detail:
          "Invisible tracking pixels and wrapped redirect links flag modern spam filters. SignalSDR optimizes for clean plain-text delivery and direct reply tracking.",
      },
      {
        title: "Monitor Brevo vs Resend vs Gmail Behavior",
        detail:
          "Send-only relays (Brevo 300/day, Resend 100/day) excel for high-deliverability initial sends when domain DKIM/SPF are verified; Google OAuth / Zoho / Custom SMTP support full bidirectional IMAP reply auto-stop.",
      },
    ],
    troubleshooting: [
      {
        issue: "Inbox shows DKIM WARNING in /inboxes",
        fix: "Enter the exact DKIM selector issued by your provider (for example 's1', 'brevo1', or 'resend') in the DKIM Selector field and click Re-verify DNS.",
      },
      {
        issue: "Inbox automatically switched to PAUSED",
        fix: "Your bounce rate crossed the 5% safety threshold. Clean remaining leads via MX/SMTP verification, remove invalid contacts, and toggle the inbox back to ACTIVE.",
      },
    ],
    faqs: [
      {
        q: "How does sticky sender threading improve deliverability?",
        a: "Receiving mail servers trust consistent sender-to-recipient pairs with valid In-Reply-To and References headers far more than follow-ups arriving from a different email address.",
      },
      {
        q: "Are Out-of-Office replies counted as real replies?",
        a: "No. SignalSDR inspects Auto-Submitted, X-Autoreply, Precedence headers, and body patterns to classify OOO separately so genuine sequences continue safely.",
      },
    ],
  },
  {
    slug: "pricing",
    title: "Free-First Architecture, LLM Waterfall & BYOK Scaling Guide",
    shortTitle: "Pricing & BYOK Guide",
    category: "Product",
    accent: "marigold",
    readTime: "5 min guide",
    pageHref: "/pricing",
    pageLabel: "View Pricing Page",
    workspaceHref: "/settings",
    workspaceLabel: "Configure BYOK Keys",
    summary:
      "Understand how SignalSDR delivers an all-in-one outbound stack starting at $0/mo using open-source workers, a multi-provider free LLM waterfall, and encrypted BYOK keys with zero markup.",
    prerequisites: [
      "Optional free API keys from Google AI Studio (Gemini), Groq, or OpenRouter",
      "A SignalSDR workspace account (/signup)",
    ],
    steps: [
      {
        num: "01",
        title: "Compare Plan Tiers & Capacity",
        description:
          "Pick the tier matching your active campaign count, connected subdomain inboxes, and team workflow.",
        checklist: [
          "Free Starter ($0/mo): 1 active campaign, 2 subdomain inboxes, AI ICP interview, 50 verified leads/mo (unlimited via CSV + BYOK).",
          "Growth ($39/mo): Unlimited active campaigns, up to 15 subdomain inboxes, 1,000+ enriched leads/mo, A/B testing, priority routing.",
          "Agency ($129/mo): Multi-client isolated workspaces, unlimited subdomain inboxes, white-label reports, dedicated queue priority.",
        ],
      },
      {
        num: "02",
        title: "Add Free-Tier BYOK Keys in Settings",
        description:
          "SignalSDR prioritizes your workspace's AES-256-GCM encrypted BYOK keys at the top of the LLM waterfall so you pay zero platform markup.",
        checklist: [
          "Open /settings and paste a free Google Gemini AI Studio key, Groq key, or OpenRouter key.",
          "Optionally add OpenAI or Anthropic keys for custom prompt generation, or Apollo/Hunter keys for extra lead enrichment.",
          "Click Encrypt & Save Keys—keys are encrypted with AES-256-GCM before hitting PostgreSQL.",
        ],
      },
      {
        num: "03",
        title: "Understand Circuit Breakers & Automatic Failover",
        description:
          "If a free-tier LLM hits its requests-per-minute quota, SignalSDR trips a temporary Redis circuit breaker and routes to the next healthy provider automatically.",
        checklist: [
          "Inspect live status chips (HEALTHY vs tripped) inside Settings -> LLM Circuit Breaker Health.",
          "Click Reset after rotating or upgrading an API key to re-enable that provider immediately.",
          "Combine free Brevo (300/day) or Resend (100/day) relays with free LLM keys to run outbound at $0 infrastructure overhead.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Pair Free LLMs With Paid-Grade Verification",
        detail:
          "SignalSDR performs MX and SMTP RCPT verification natively using dnspython and aiosmtplib—eliminating separate $49/mo verification subscriptions.",
      },
      {
        title: "Use CSV Upload on Free Starter",
        detail:
          "Bring your own CSV lead lists on Free Starter to verify and personalize unlimited contacts using your own BYOK keys and connected inboxes.",
      },
    ],
    troubleshooting: [
      {
        issue: "All LLM providers report exhausted during bulk drafting",
        fix: "Add a secondary free key (e.g. both Groq and OpenRouter) in /settings so the waterfall fails over cleanly under batch concurrency.",
      },
      {
        issue: "Want to replace an expired BYOK key",
        fix: "Enter the new key in the corresponding input inside /settings and submit; blank fields preserve existing encrypted keys.",
      },
    ],
    faqs: [
      {
        q: "Does SignalSDR charge per-token markup on BYOK keys?",
        a: "Zero markup. Requests made with your BYOK keys bill directly to your own provider account (including free tiers).",
      },
      {
        q: "Are BYOK keys visible to other workspaces or team UI?",
        a: "No. Keys are encrypted at rest via AES-256-GCM, isolated via PostgreSQL Row-Level Security, and only masked previews are returned to the UI.",
      },
    ],
  },
  {
    slug: "create-account",
    title: "Create Account & First-Workspace Setup Guide",
    shortTitle: "Create Account Guide",
    category: "Workspace",
    accent: "ultramarine",
    readTime: "4 min guide",
    pageHref: "/signup",
    pageLabel: "Open Create Account Page",
    workspaceHref: "/signup",
    workspaceLabel: "Create Free Workspace",
    summary:
      "Provision your SignalSDR workspace in under 60 seconds, carry over any website URL from the landing page, and choose between 1-Click Autopilot or guided onboarding.",
    prerequisites: [
      "A valid work email address",
      "A password of at least 8 characters",
      "Your company or product website URL (optional during signup)",
    ],
    steps: [
      {
        num: "01",
        title: "Provision Your Tenant Workspace",
        description:
          "Open /signup and submit your full name, workspace/company name, work email, and an 8+ character password.",
        checklist: [
          "If you entered a website URL on the homepage, confirm the purple 'Website queued for ICP analysis' banner appears at the top of the signup card.",
          "Use your real company/workspace name so team logs and profile labels stay organized.",
          "Upon registration, SignalSDR issues a scoped JWT session and creates an isolated PostgreSQL RLS tenant.",
        ],
      },
      {
        num: "02",
        title: "Check Backend & API Readiness",
        description:
          "If running SignalSDR self-hosted locally, ensure Docker Compose infrastructure (PostgreSQL 16 + Redis 7 + FastAPI) is online.",
        checklist: [
          "Look for any amber API Status Banner inside the signup card; if absent, the FastAPI backend is healthy.",
          "Local Docker deployments run API on port 8000 and Next.js web on port 3000.",
        ],
      },
      {
        num: "03",
        title: "Choose Guided Setup or 1-Click Autopilot",
        description:
          "After signup you land in /onboarding where you can complete the 5-question ICP interview—or switch straight to /dashboard for 1-Click Autopilot.",
        checklist: [
          "First-time users: add at least one free Gemini/Groq/OpenRouter key in /settings if platform keys aren't pre-set.",
          "Connect a sender email in /inboxes before launching live campaign sending.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Use a Dedicated Workspace Name",
        detail:
          "Agencies managing multiple clients should create separate workspaces per client brand so Global Suppression Lists and BYOK vaults remain cleanly isolated.",
      },
    ],
    troubleshooting: [
      {
        issue: "Backend API not reachable warning on /signup",
        fix: "Start the API and database with `docker compose up -d` locally or verify `NEXT_PUBLIC_API_URL` points to your deployed FastAPI origin.",
      },
      {
        issue: "Email already registered error",
        fix: "Use /login to sign into your existing workspace or register with a distinct work email.",
      },
    ],
    faqs: [
      {
        q: "Do I need a credit card to create an account?",
        a: "No. Free Starter activates immediately on signup with zero payment details required.",
      },
    ],
  },
  {
    slug: "sign-in",
    title: "Workspace Sign-In, JWT Sessions & Security Guide",
    shortTitle: "Sign In Guide",
    category: "Workspace",
    accent: "vermilion",
    readTime: "3 min guide",
    pageHref: "/login",
    pageLabel: "Open Sign In Page",
    workspaceHref: "/login",
    workspaceLabel: "Sign In to Workspace",
    summary:
      "Sign in securely to your SignalSDR workspace, preserve queued website URL redirects into onboarding, and keep API credentials and session tokens protected.",
    prerequisites: [
      "An active SignalSDR account created via /signup",
      "Reachable backend API configured via NEXT_PUBLIC_API_URL",
    ],
    steps: [
      {
        num: "01",
        title: "Authenticate With Your Work Email",
        description:
          "Visit /login and sign in with your registered work email and password. SignalSDR verifies bcrypt-hashed credentials and returns a signed HS256 JWT.",
        checklist: [
          "Sessions persist cleanly across browser reloads via local workspace token storage.",
          "If a `?url=...` query parameter is present, signing in routes directly to `/onboarding?url=...` so no context is lost.",
          "Standard sign-ins route directly to the `/dashboard` 1-Click Autopilot launchpad.",
        ],
      },
      {
        num: "02",
        title: "Verify Active AI Engine & Inbox Status",
        description:
          "Once authenticated, inspect the bottom-left dark sidebar widget in DashboardShell to confirm AI Engine readiness and connected inboxes.",
        checklist: [
          "Look for the green 'N Ready' indicator under AI Engine in the sidebar.",
          "If it displays 'Add Key', click 'Add OpenRouter key ->' to configure your BYOK vault.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Sign Out on Shared Machines",
        detail:
          "Use the Sign Out button at the bottom of the dashboard sidebar to clear your local JWT token immediately on shared workstations.",
      },
    ],
    troubleshooting: [
      {
        issue: "Redirected back to /login when visiting /onboarding or /inboxes",
        fix: "Dashboard routes require a valid JWT session. Sign in at /login and you can immediately access every workspace module.",
      },
      {
        issue: "401 Unauthorized after changing APP_SECRET_KEY",
        fix: "Rotating APP_SECRET_KEY invalidates older JWTs. Sign out or clear browser storage and sign in again.",
      },
    ],
    faqs: [
      {
        q: "Why did clicking a workspace link ask me to sign in?",
        a: "Workspace tools (/dashboard, /onboarding, /inboxes, /campaigns) operate on live tenant data protected by PostgreSQL RLS and require authentication. Public pages (/icp-interview, /dns-checker, /guides) are always open without login.",
      },
    ],
  },
  {
    slug: "icp-interview",
    title: "Context Ingestion & 5-Question ICP Lock Guide",
    shortTitle: "ICP Interview Guide",
    category: "Workspace",
    accent: "marigold",
    readTime: "6 min guide",
    pageHref: "/icp-interview",
    pageLabel: "View ICP Interview Page",
    workspaceHref: "/onboarding",
    workspaceLabel: "Launch Live ICP Interview",
    summary:
      "Turn raw websites, pitch decks, and product docs into a structured, locked ICP_BLUEPRINT.json through SignalSDR's 5-question AI cross-questioning workflow.",
    prerequisites: [
      "A SignalSDR workspace session (/signup or /login)",
      "Your website URL, raw product pitch, or PDF/DOCX sales deck",
    ],
    steps: [
      {
        num: "01",
        title: "Choose Your Context Input Mode",
        description:
          "SignalSDR accepts one or more URLs, free-form pitch text, and uploaded PDF/DOCX documents up to 10 MB in a single ingestion pass.",
        checklist: [
          "Enter your homepage plus optional /pricing or /customers URLs for sharper proof points.",
          "Upload a pitch deck if your homepage copy is high-level or brand-focused.",
          "Combine URL + raw pitch notes when targeting a brand-new vertical.",
        ],
      },
      {
        num: "02",
        title: "Answer the 5 AI Cross-Questions",
        description:
          "Instead of guessing, the AI interviewer pinpoints gaps around decision-maker persona, company size, geography, core trigger, and CTA.",
        checklist: [
          "Click quick-reply suggestion chips to speed through standard answers, or type custom nuances.",
          "Review 'why it matters' hints on each question to keep answers concrete and testable.",
          "Use 'Auto-Finish & Launch' if you want SignalSDR to lock suggested answers and build a starter campaign immediately.",
        ],
      },
      {
        num: "03",
        title: "Review & Lock ICP_BLUEPRINT.json",
        description:
          "Synthesize your answers into an editable ICP Blueprint (buyer personas, target industries, headcount range, pain points, search keywords) and lock it.",
        checklist: [
          "Verify buyer_personas lists 2–4 realistic job titles (e.g. 'VP Sales', 'Head of Growth').",
          "Confirm geographies and employee ranges match accounts you actually want to contact.",
          "Toggle 'Lock ICP Blueprint' to unlock campaign creation and automated query translation.",
        ],
        codeBlock: {
          label: "Sample Locked ICP Blueprint Shape",
          language: "json",
          content:
            "{\n  \"buyer_personas\": [\"Head of Growth\", \"VP of Sales\"],\n  \"target_industries\": [\"B2B SaaS\", \"Fintech\"],\n  \"company_size\": { \"min_employees\": 20, \"max_employees\": 200 },\n  \"geographies\": [\"United States\", \"United Kingdom\"],\n  \"core_pain_point\": \"Fragmented outbound tools and main-domain spam risk\",\n  \"primary_cta\": \"15-min walkthrough or 2 sample drafts\"\n}",
        },
      },
    ],
    bestPractices: [
      {
        title: "Narrow Beats Broad",
        detail:
          "Targeting 'Series A B2B SaaS · 20–120 FTE · VP Sales' converts dramatically higher than 'Tech companies of all sizes'.",
      },
      {
        title: "Save Multiple Profiles per Offer",
        detail:
          "Use the profile selector in /onboarding to maintain distinct locked ICP Blueprints for different product lines or geographies.",
      },
    ],
    troubleshooting: [
      {
        issue: "URL scraper returns sparse summary on JS-heavy site",
        fix: "Paste 3–5 bullet points of your offer, pricing, and ideal buyer into the Raw Text box alongside the URL before clicking Ingest.",
      },
    ],
    faqs: [
      {
        q: "Can I unlock and edit my ICP Blueprint later?",
        a: "Yes. Inside /onboarding, select your saved profile and click Unlock to refine personas, industries, or keywords anytime.",
      },
    ],
  },
  {
    slug: "dns-checker",
    title: "Subdomain DNS Checker, SPF/DKIM/DMARC & Provider Relay Guide",
    shortTitle: "DNS Checker Guide",
    category: "Workspace",
    accent: "mint",
    readTime: "7 min guide",
    pageHref: "/dns-checker",
    pageLabel: "View DNS Checker Page",
    workspaceHref: "/inboxes",
    workspaceLabel: "Open Live DNS Checker",
    summary:
      "Configure SPF, DKIM, and DMARC records properly on outbound subdomains and connect Brevo (300/day free), Resend (100/day free), Google 1-Click OAuth, Zoho Mail, or Custom SMTP inside SignalSDR.",
    prerequisites: [
      "Access to DNS TXT records for your sending domain or subdomain",
      "Credentials or OAuth access for your chosen provider (Brevo, Resend, Google, Zoho, or custom SMTP)",
    ],
    steps: [
      {
        num: "01",
        title: "Pick the Right Sender Provider Preset",
        description:
          "In /inboxes, select one of the built-in presets or use 1-Click Google OAuth to avoid App Password friction.",
        checklist: [
          "Brevo (300/day Free): Send-only SMTP relay (`smtp-relay.brevo.com:587`) using your Brevo SMTP Login + SMTP Key.",
          "Resend (100/day Free): Send-only SMTP relay (`smtp.resend.com:465`) with username `resend` and your Resend API key.",
          "Gmail / Google Workspace: Connect via 1-Click OAuth (REST API send + reply sync) or SMTP `smtp.gmail.com:587` + App Password.",
          "Zoho (.in / .com) & Custom SMTP: Full SMTP + IMAP (`993`) bidirectional send and reply sync.",
        ],
      },
      {
        num: "02",
        title: "Publish Clean SPF, DKIM & DMARC TXT Records",
        description:
          "Ensure each DNS check returns PASS instead of WARNING or FAIL before enabling high daily sending limits.",
        checklist: [
          "SPF: Publish exactly ONE `v=spf1` record at the sending domain/subdomain with `-all` or `~all`.",
          "DKIM: Publish your provider's public key TXT record and specify its selector (e.g. `default`, `google`, `resend`, `zoho`) when connecting.",
          "DMARC: Publish `_dmarc.<domain>` TXT with `v=DMARC1; p=quarantine;` (avoid staying permanently on `p=none`).",
        ],
        codeBlock: {
          label: "DNS Records Verified by SignalSDR dns_checker.py",
          language: "dns",
          content:
            "; 1. SPF (Exactly one record)\n@              IN TXT  \"v=spf1 include:_spf.google.com ~all\"\n\n; 2. DKIM (Matches selector field in /inboxes)\ngoogle._domainkey IN TXT \"v=DKIM1; k=rsa; p=<YOUR_PUBLIC_KEY>\"\n\n; 3. DMARC (Enforced policy for PASS status)\n_dmarc         IN TXT  \"v=DMARC1; p=quarantine; pct=100;\"",
        },
      },
      {
        num: "03",
        title: "Run Live Verification & Test Send",
        description:
          "After connecting your inbox, inspect the SPF / DKIM / DMARC badges and fire a real test email to verify end-to-end delivery.",
        checklist: [
          "Click Re-verify DNS inside /inboxes after DNS changes propagate (usually 1–5 minutes on Cloudflare).",
          "Enter your personal inbox under Test Send to inspect Message-ID delivery and header alignment.",
          "Note that send-only relays (`imap_host: smtp-only`) skip IMAP polling and still enforce SPF/DKIM/DMARC.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Never Merge Two Separate SPF Records",
        detail:
          "Creating two `v=spf1` TXT records causes an automatic WARNING/PermError. Combine includes into one single record, e.g. `v=spf1 include:_spf.google.com include:spf.brevo.com ~all`.",
      },
      {
        title: "Match Reply-To When Using Send-Only Relays",
        detail:
          "If you send through Brevo or Resend (`smtp-only`), configure your Reply-To or pair a Gmail/Zoho IMAP inbox if you want automated IMAP reply detection.",
      },
    ],
    troubleshooting: [
      {
        issue: "SPF shows WARNING: Multiple SPF records detected",
        fix: "Delete duplicate `v=spf1` TXT records in your DNS zone and merge all `include:` mechanisms into one TXT record.",
      },
      {
        issue: "DMARC shows WARNING: p=none",
        fix: "Update `_dmarc` TXT from `p=none` to `p=quarantine` once SPF and DKIM show PASS.",
      },
    ],
    faqs: [
      {
        q: "Which DKIM selectors does SignalSDR check automatically?",
        a: "Your custom selector first, followed by common selectors: default, google, selector1, selector2, zoho, k1, dkim, mail, s1, and s2.",
      },
    ],
  },
  {
    slug: "privacy",
    title: "Data Privacy, AES-256-GCM Vault & PostgreSQL RLS Security Guide",
    shortTitle: "Privacy & Security Guide",
    category: "Legal",
    accent: "ultramarine",
    readTime: "5 min guide",
    pageHref: "/privacy",
    pageLabel: "Read Privacy Policy",
    workspaceHref: "/settings",
    workspaceLabel: "Manage Vault & Keys",
    summary:
      "Learn how SignalSDR safeguards workspace data, encrypts SMTP/IMAP credentials and BYOK LLM keys with AES-256-GCM, and enforces tenant isolation via PostgreSQL Row-Level Security.",
    prerequisites: [
      "Understanding of workspace roles and credential custody",
      "Optional self-hosted `.env` configuration review for private deployments",
    ],
    steps: [
      {
        num: "01",
        title: "Inspect Encryption at Rest (AES-256-GCM)",
        description:
          "Every sensitive credential—SMTP passwords, Google OAuth refresh tokens, and BYOK LLM/enrichment keys—is encrypted before storage using authenticated AES-256-GCM.",
        checklist: [
          "Plaintext keys are never written unencrypted to database tables or logs.",
          "UI responses only surface masked suffixes/prefixes (e.g. `Saved: AIza...9xQ`).",
          "Self-hosters control the root `CREDENTIAL_ENCRYPTION_KEY` in environment variables.",
        ],
      },
      {
        num: "02",
        title: "Verify Multi-Tenant PostgreSQL RLS Isolation",
        description:
          "Workspace queries run scoped to authenticated `workspace_id` claims enforced via PostgreSQL 16 Row-Level Security (RLS) policies.",
        checklist: [
          "Prospect records, campaign prompts, drafts, and reply threads cannot cross tenant boundaries.",
          "Global Suppression Lists remain strictly per-workspace so opt-outs and blocklists stay private.",
        ],
      },
      {
        num: "03",
        title: "Control Data Deletion & Opt-Out Hygiene",
        description:
          "Delete connected inboxes, clear suppression entries, or rotate BYOK keys at any time inside your workspace.",
        checklist: [
          "Remove unused inboxes immediately via `/inboxes`.",
          "Overwrite or clear stored API keys in `/settings`.",
          "Honor prospect deletion and opt-out requests via one-click unsubscribe tokens.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Rotate Production Secrets Before Launch",
        detail:
          "Self-hosted deployments must replace default development `APP_SECRET_KEY` and `CREDENTIAL_ENCRYPTION_KEY` values in `.env` with unique 32+ byte cryptographic secrets.",
      },
    ],
    troubleshooting: [
      {
        issue: "Need to revoke a connected Gmail OAuth or SMTP credential",
        fix: "Delete the inbox inside `/inboxes` and revoke the app password or OAuth permission in your Google Account security settings.",
      },
    ],
    faqs: [
      {
        q: "Does SignalSDR sell or share uploaded CSV lead lists?",
        a: "Never. Your CSV imports, enriched company notes, and reply logs remain isolated inside your workspace and are never pooled into shared prospecting databases.",
      },
    ],
  },
  {
    slug: "terms",
    title: "Acceptable Outbound Use, Sending Caps & Workspace Terms Guide",
    shortTitle: "Terms & Usage Guide",
    category: "Legal",
    accent: "marigold",
    readTime: "4 min guide",
    pageHref: "/terms",
    pageLabel: "Read Terms of Service",
    workspaceHref: "/settings",
    workspaceLabel: "Review Workspace Controls",
    summary:
      "Practical summary of SignalSDR Terms of Service—covering authorized sending domains, inbox daily caps, bounce thresholds, BYOK compliance, and account responsibilities.",
    prerequisites: [
      "An authorized business identity and legitimate B2B outbound purpose",
      "Verified ownership of connected sender domains and inboxes",
    ],
    steps: [
      {
        num: "01",
        title: "Authorize Only Owned Sender Domains",
        description:
          "You may only connect email accounts and subdomains that you own or have explicit organizational authorization to operate.",
        checklist: [
          "Configure accurate sender names (`Alex Rivera` or `Alex at Acme`) without impersonating third parties.",
          "Maintain valid SPF, DKIM, and DMARC records on every connected domain.",
        ],
      },
      {
        num: "02",
        title: "Respect Built-In Quota & Safety Guardrails",
        description:
          "SignalSDR enforces per-inbox daily limits (1–200, default 30/day), minimum inter-send gaps, and >5% bounce auto-pause to protect shared ecosystem health.",
        checklist: [
          "Do not attempt to bypass suppression lists or re-upload unsubscribed contacts.",
          "Keep bounce rates below 5% by verifying lead emails before campaign launch.",
        ],
      },
      {
        num: "03",
        title: "Abide by BYOK & Third-Party Provider Terms",
        description:
          "When using BYOK keys (Gemini, Groq, OpenRouter, OpenAI, Anthropic, Apollo, Hunter) or relays (Brevo, Resend, Gmail), you remain subject to each provider's acceptable use policy.",
        checklist: [
          "Never store unauthorized or leaked third-party API keys in your vault.",
          "Monitor rate limits across free-tier providers.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Document Legitimate B2B Interest",
        detail:
          "Keep your locked ICP Blueprint aligned with verifiable B2B buyers whose roles directly relate to your product offering.",
      },
    ],
    troubleshooting: [
      {
        issue: "Campaign paused due to bounce rate threshold",
        fix: "Remove unverified or catch-all addresses, verify fresh contacts, and keep invalid rates well under 5% before resuming.",
      },
    ],
    faqs: [
      {
        q: "Can agencies operate client campaigns under one account?",
        a: "Yes—on the Agency tier or with separate isolated workspaces per client domain and suppression list.",
      },
    ],
  },
  {
    slug: "anti-spam",
    title: "CAN-SPAM, GDPR, India DPDP 2023 & RFC 8058 Compliance Guide",
    shortTitle: "Compliance Playbook",
    category: "Legal",
    accent: "vermilion",
    readTime: "6 min guide",
    pageHref: "/anti-spam",
    pageLabel: "Read Anti-Spam Policy",
    workspaceHref: "/settings",
    workspaceLabel: "Open Suppression List",
    summary:
      "Operational checklist for running lawful, respectful B2B outreach compliant with US CAN-SPAM, EU/UK GDPR, India DPDP Act 2023, and Gmail/Yahoo bulk sender RFC 8058 mandates.",
    prerequisites: [
      "Accurate sender identity and valid business postal/contact details in outreach signatures",
      "Active Global Suppression List in /settings",
    ],
    steps: [
      {
        num: "01",
        title: "Enforce RFC 8058 One-Click Unsubscribe",
        description:
          "SignalSDR attaches signed `List-Unsubscribe` and `List-Unsubscribe-Post` headers plus a clickable opt-out link backed by `/api/v1/unsubscribe/{token}`.",
        checklist: [
          "Both GET (human click -> `/unsubscribe/[token]`) and POST (mail-client one-click) cancel every QUEUED and DRAFT follow-up immediately.",
          "Unsubscribed addresses are automatically inserted into `suppression_list` with reason `UNSUBSCRIBED`.",
        ],
      },
      {
        num: "02",
        title: "Verify Automatic STOP Reply Suppression",
        description:
          "SignalSDR's incoming classifier scans reply subjects and first lines for opt-out signals (`stop`, `unsubscribe`, `remove me`, `please stop emailing`).",
        checklist: [
          "Matched messages are classified as `UNSUBSCRIBE` instead of normal replies.",
          "The lead's `sequence_status` updates immediately and future follow-ups are cancelled.",
        ],
      },
      {
        num: "03",
        title: "Pre-Seed Your Global Suppression List",
        description:
          "Before importing leads, add competitors, existing customers, investors, and internal opt-out lists in Settings -> Global Suppression List.",
        checklist: [
          "Block exact emails (`alex@competitor.com`) or full domains (`competitor.io`).",
          "SignalSDR checks both auto-discovered leads and CSV uploads against the Global Suppression List before insertion.",
        ],
        codeBlock: {
          label: "Sample Global Suppression Entries",
          language: "text",
          content:
            "existing-customer.com\ncompetitor-hq.io\ndo-not-contact@example.com\noptout-partner@acme.org",
        },
      },
      {
        num: "04",
        title: "Align Copy With Regional B2B Rules",
        description:
          "Ensure honest subjects, clear business identification, and relevant B2B targeting under CAN-SPAM, GDPR, and India DPDP 2023.",
        checklist: [
          "CAN-SPAM: Honest `From` and `Subject` lines, clear opt-out, valid business identity.",
          "GDPR: Target strictly relevant B2B corporate roles with documented legitimate interest and immediate opt-out.",
          "India DPDP 2023: Process only purpose-bound professional data and honor erasure/opt-out requests promptly.",
        ],
      },
    ],
    bestPractices: [
      {
        title: "Never Hide Opt-Out Instructions",
        detail:
          "A plain-text line like 'Reply STOP if this isn't relevant' actually improves trust and protects sender spam-complaint rates below Gmail/Yahoo's 0.3% threshold.",
      },
    ],
    troubleshooting: [
      {
        issue: "A prospect emailed asking to be removed from a different address",
        fix: "Add their company domain or secondary email manually inside `/settings` -> Global Suppression List so future discovery skips them.",
      },
    ],
    faqs: [
      {
        q: "How fast does one-click unsubscribe take effect?",
        a: "Instantly. Hitting `/api/v1/unsubscribe/{token}` executes an atomic PostgreSQL transaction adding the address to `suppression_list`, marking the lead `UNSUBSCRIBED`, and cancelling all QUEUED/DRAFT steps.",
      },
    ],
  },
];

export function getGuideBySlug(slug: string): GuideItem | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function getAccentClasses(accent: GuideAccent) {
  switch (accent) {
    case "vermilion":
      return {
        badge: "vermilion" as const,
        bgSoft: "bg-[#FFF0EB]",
        bgSolid: "bg-[#FF4D24]",
        textOnSolid: "text-[#14121B]",
        shadow: "shadow-[6px_6px_0px_#14121B]",
        accentShadow: "shadow-[6px_6px_0px_#FF4D24]",
        bar: "bg-[#FF4D24]",
      };
    case "ultramarine":
      return {
        badge: "violet" as const,
        bgSoft: "bg-[#EDE9FF]",
        bgSolid: "bg-[#4B2BFF]",
        textOnSolid: "text-white",
        shadow: "shadow-[6px_6px_0px_#14121B]",
        accentShadow: "shadow-[6px_6px_0px_#4B2BFF]",
        bar: "bg-[#4B2BFF]",
      };
    case "marigold":
      return {
        badge: "amber" as const,
        bgSoft: "bg-[#FFF7D6]",
        bgSolid: "bg-[#FFD22B]",
        textOnSolid: "text-[#14121B]",
        shadow: "shadow-[6px_6px_0px_#14121B]",
        accentShadow: "shadow-[6px_6px_0px_#FFD22B]",
        bar: "bg-[#FFD22B]",
      };
    case "mint":
      return {
        badge: "emerald" as const,
        bgSoft: "bg-[#E2FCEF]",
        bgSolid: "bg-[#14EB9B]",
        textOnSolid: "text-[#14121B]",
        shadow: "shadow-[6px_6px_0px_#14121B]",
        accentShadow: "shadow-[6px_6px_0px_#14EB9B]",
        bar: "bg-[#14EB9B]",
      };
  }
}
