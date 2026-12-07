"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Ban,
  Check,
  GitBranch,
  Globe,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { HeroPipelineShowcase } from "@/components/marketing/hero-pipeline-showcase";
import { BentoFeaturesSection } from "@/components/marketing/bento-features";
import { FaqAndFooter } from "@/components/marketing/faq-and-footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthToken } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";

const HOW_IT_WORKS_STEPS = [
  {
    num: "01",
    title: "Drop Your Business Context",
    desc: "Paste text, enter a URL, or upload a PDF/DOCX deck.",
    stampBg: "bg-[#FF4D24] text-[#14121B]",
    barBg: "bg-[#FF4D24]",
  },
  {
    num: "02",
    title: "Answer 5 Smart Cross-Questions",
    desc: "AI interviews you to lock down exact ICP, buyer pain points, proof points, and CTA.",
    stampBg: "bg-[#FFD22B] text-[#14121B]",
    barBg: "bg-[#FFD22B]",
  },
  {
    num: "03",
    title: "Auto-Discover & Verify Leads",
    desc: "Converts ICP into prospect lists (or CSV upload) with built-in MX & SMTP verification.",
    stampBg: "bg-[#14EB9B] text-[#14121B]",
    barBg: "bg-[#14EB9B]",
  },
  {
    num: "04",
    title: "Hyper-Personalize With Custom Prompts",
    desc: "Unique plain-text cold emails per prospect using editable AI prompts.",
    stampBg: "bg-[#4B2BFF] text-white",
    barBg: "bg-[#4B2BFF]",
  },
  {
    num: "05",
    title: "Send Safely Across Subdomains",
    desc: "Connect multiple subdomain inboxes with round-robin rotation, daily caps, jitter, and SPF/DKIM/DMARC checks.",
    stampBg: "bg-[#FF8C70] text-[#14121B]",
    barBg: "bg-[#FF4D24]",
  },
  {
    num: "06",
    title: "Interval Follow-Ups That Stop on Reply",
    desc: "Threaded follow-ups run automatically and halt the moment a prospect replies.",
    stampBg: "bg-[#14121B] text-[#FFD22B]",
    barBg: "bg-[#14121B]",
  },
];

const DELIVERABILITY_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Mandatory DNS Checks",
    desc: "Instant SPF, DKIM, and DMARC verification before sending a single email.",
    iconBg: "bg-[#14EB9B] text-[#14121B]",
    accentBar: "bg-[#14EB9B]",
  },
  {
    icon: GitBranch,
    title: "Sticky Sender Threading",
    desc: "Follow-ups always send from the exact same subdomain inbox with In-Reply-To headers.",
    iconBg: "bg-[#4B2BFF] text-white",
    accentBar: "bg-[#4B2BFF]",
  },
  {
    icon: Timer,
    title: "Human-Like Jitter & Daily Caps",
    desc: "Randomized inter-send delays plus strict per-inbox caps protect sender reputation.",
    iconBg: "bg-[#FFD22B] text-[#14121B]",
    accentBar: "bg-[#FFD22B]",
  },
  {
    icon: Ban,
    title: "Auto-Pause & Global Suppression",
    desc: "Auto-pause on >5% bounce spikes plus one-click unsubscribe and Reply STOP suppression.",
    iconBg: "bg-[#FF4D24] text-[#14121B]",
    accentBar: "bg-[#FF4D24]",
  },
];

const DNS_TELEMETRY_CHIPS = [
  { label: "SPF RECORD", status: "PASS", color: "text-[#14EB9B] border-[#14EB9B]/40 bg-[#14EB9B]/10" },
  { label: "DKIM 2048-BIT", status: "VERIFIED", color: "text-[#FFD22B] border-[#FFD22B]/40 bg-[#FFD22B]/10" },
  { label: "DMARC POLICY", status: "ENFORCED", color: "text-[#D8D0FF] border-[#8C78FF]/45 bg-[#4B2BFF]/20" },
  { label: "BOUNCE GUARD", status: "0.4% < 5%", color: "text-[#FF8C70] border-[#FF785A]/45 bg-[#FF4D24]/15" },
];

const PRICING_TIERS = [
  {
    name: "Free Starter",
    price: "$0",
    period: "/mo",
    desc: "Everything you need to validate your outbound ICP at $0 burn.",
    popular: false,
    dark: false,
    cta: "Start Free",
    href: "/signup?plan=free",
    features: [
      "1 active campaign",
      "2 connected subdomain inboxes",
      "AI ICP cross-questioning & lock",
      "50 verified leads/mo (unlimited via CSV/BYOK)",
      "Custom prompts & automated follow-ups",
    ],
  },
  {
    name: "Growth",
    price: "$39",
    period: "/mo",
    desc: "Built for founders & lean sales teams scaling daily outbound.",
    popular: true,
    dark: false,
    cta: "Start Free / Upgrade",
    href: "/signup?plan=growth",
    features: [
      "Unlimited active campaigns",
      "Up to 15 subdomain inboxes",
      "1,000+ enriched leads/mo",
      "A/B subject line testing",
      "Priority AI waterfall routing & webhooks",
    ],
  },
  {
    name: "Agency",
    price: "$129",
    period: "/mo",
    desc: "Multi-client workspaces and unlimited subdomain capacity.",
    popular: false,
    dark: true,
    cta: "Early Access",
    href: "/signup?plan=agency",
    features: [
      "Multi-client isolated workspaces",
      "Unlimited subdomain inboxes",
      "White-label campaign reports",
      "Higher enrichment & batch quotas",
      "Dedicated queue priority",
    ],
  },
];

const TICKER_ITEMS = [
  { label: "URL INGESTION", dot: "text-[#FF4D24]" },
  { label: "AI ICP INTERVIEW", dot: "text-[#FFD22B]" },
  { label: "MX + SMTP VERIFY", dot: "text-[#14EB9B]" },
  { label: "CUSTOM PROMPT STUDIO", dot: "text-[#8C78FF]" },
  { label: "SUBDOMAIN ROTATION", dot: "text-[#FF4D24]" },
  { label: "AUTO-STOP ON REPLY", dot: "text-[#14EB9B]" },
];

export function LandingClient() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [heroUrl, setHeroUrl] = useState("");
  const [urlError, setUrlError] = useState("");

  function handleHeroSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = heroUrl.trim();
    if (!trimmed) {
      setUrlError("Enter your website URL (e.g. https://yourcompany.com)");
      return;
    }
    setUrlError("");
    trackEvent("hero_url_submitted", { url: trimmed });
    const targetParam = encodeURIComponent(trimmed);
    const token = getAuthToken();
    router.push(token ? `/onboarding?url=${targetParam}` : `/signup?url=${targetParam}`);
  }

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#14121B]">
      <MarketingNavbar />

      {/* Section 2: Vibrant Poster Hero Section */}
      <section className="relative overflow-hidden pt-14 pb-20 lg:pt-20 lg:pb-28 poster-grid-bg">
        {/* Decorative Risograph ink washes behind poster canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FF4D24]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 -right-24 h-96 w-96 rounded-full bg-[#FFD22B]/25 blur-3xl"
        />

        {/* Desktop Floating Poster Stickers */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden xl:flex animate-poster-float absolute left-8 top-32 items-center gap-2 rounded-2xl border-2 border-[#14121B] bg-[#14EB9B] px-3.5 py-2 font-mono text-xs font-extrabold text-[#14121B] shadow-[4px_4px_0px_#14121B]"
        >
          <span className="h-2 w-2 rounded-full bg-[#14121B]" />
          MX + SMTP VERIFIED
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none hidden xl:flex animate-poster-float-alt absolute right-8 top-40 items-center gap-2 rounded-2xl border-2 border-[#14121B] bg-[#4B2BFF] px-3.5 py-2 font-mono text-xs font-extrabold text-white shadow-[4px_4px_0px_#14121B]"
        >
          <span className="h-2 w-2 rounded-full bg-[#FFD22B]" />
          AUTO-STOP ON REPLY
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#14121B] bg-[#FFD22B] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} />
            ALL-IN-ONE AUTONOMOUS AI SDR
          </motion.div>

          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-6 max-w-4xl font-display text-4xl sm:text-6xl md:text-[4.25rem] font-extrabold tracking-[-0.035em] leading-[1.03] text-[#14121B]"
          >
            Turn Your Website URL Into{" "}
            <span className="relative inline-block px-2.5 py-0.5 mx-1 rounded-xl bg-[#FF4D24] text-[#14121B] border-2 border-[#14121B] shadow-[4px_4px_0px_#14121B] -rotate-[0.75deg] hover:rotate-0 transition-transform duration-200">
              Booked B2B Replies
            </span>{" "}
            On Autopilot.
          </motion.h1>

          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-6 max-w-2xl text-base md:text-lg text-[#4D4A5E] leading-relaxed font-medium"
          >
            Share your website, a doc, or a quick pitch. Our AI asks targeted cross-questions to lock your exact ICP, finds verified leads, writes hyper-personalized cold emails, and sends automated follow-ups across multiple subdomain inboxes, stopping the moment a lead replies.
          </motion.p>

          <motion.form
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleHeroSubmit}
            className="mx-auto mt-9 flex max-w-xl flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-2xl border-2 border-[#14121B] bg-white p-2 shadow-[6px_6px_0px_#14121B] focus-within:shadow-[8px_8px_0px_#4B2BFF] transition-shadow"
          >
            <div className="flex flex-1 items-center gap-2.5 px-3">
              <Globe className="h-4 w-4 shrink-0 text-[#4B2BFF]" strokeWidth={2} />
              <input
                type="text"
                value={heroUrl}
                onChange={(e) => {
                  setHeroUrl(e.target.value);
                  if (urlError) setUrlError("");
                }}
                placeholder="Enter your website URL (e.g. acmecloud.io)"
                aria-label="Enter your website URL"
                className="h-11 w-full bg-transparent text-sm font-medium text-[#14121B] placeholder:text-[#635F75] focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" className="shrink-0 group">
              Build My ICP Free
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                strokeWidth={2.2}
              />
            </Button>
          </motion.form>
          {urlError && (
            <p className="mt-2.5 text-xs font-bold text-[#D8310E]">{urlError}</p>
          )}

          <p className="mt-5 text-xs sm:text-sm font-semibold text-[#4D4A5E]">
            Free tier included &middot; Bring your own subdomain inboxes &middot; Setup in &lt; 10 mins
          </p>

          <HeroPipelineShowcase />
        </div>
      </section>

      {/* Kinetic Poster Ticker Band */}
      <div className="overflow-hidden border-y-2 border-[#14121B] bg-[#14121B] py-3.5 text-[#FAF7F0]">
        <div className="flex w-max animate-poster-marquee items-center gap-8 whitespace-nowrap font-mono text-xs font-bold tracking-widest">
          {[...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-4">
              <span>{item.label}</span>
              <span className={item.dot}>&#10022;</span>
            </span>
          ))}
        </div>
      </div>

      {/* Section 3: Problem vs. Solution */}
      <section className="py-24 lg:py-32 poster-cream-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <h2 className="font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
              Replace Your Duct-Taped Outbound Stack
            </h2>
            <p className="mt-3 text-base md:text-lg text-[#4D4A5E]">
              Stop paying four separate subscriptions to juggle CSV exports and generic merge-tag templates.
            </p>
          </motion.div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Old Fragmented Stack */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#D8310E]"
            >
              <div className="flex items-center justify-between">
                <Badge variant="rose">Old Fragmented Stack</Badge>
                <span className="font-mono text-sm font-bold text-[#BE123C]">$285-$500+/mo</span>
              </div>
              <h3 className="mt-4 font-display text-xl sm:text-2xl font-extrabold text-[#14121B]">
                4 Disconnected Tools &amp; Burned Domains
              </h3>
              <ul className="mt-5 space-y-3.5 text-sm text-[#4D4A5E]">
                {[
                  "Lead Database ($99/mo) + Email Verifier ($49/mo)",
                  "AI Copywriter ($40/mo) + Multi-Inbox Sequencer ($97/mo)",
                  "Endless CSV exports, formatting errors, and stale contacts",
                  "Generic Hi {{FirstName}} templates with sub-1% reply rates",
                  "Risk of blasting from primary company domains without DNS checks",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#BE123C] bg-[#FFF0F3] text-[#BE123C]">
                      <X className="h-3.5 w-3.5" strokeWidth={2.2} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Unified AI SDR — Vibrant Electric Ultramarine Poster Block */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: 16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl border-2 border-[#14121B] bg-[#4B2BFF] p-6 sm:p-8 text-white shadow-[8px_8px_0px_#14121B]"
            >
              <div className="flex items-center justify-between">
                <Badge variant="amber">Unified AI SDR</Badge>
                <span className="rounded-full border-2 border-[#14121B] bg-[#14EB9B] px-3 py-0.5 font-mono text-xs font-extrabold text-[#14121B]">
                  Starts at $0/mo
                </span>
              </div>
              <h3 className="mt-4 font-display text-xl sm:text-2xl font-extrabold text-white">
                One Autonomous Pipeline from URL to Reply
              </h3>
              <ul className="mt-5 space-y-3.5 text-sm text-[#F2EFFF]">
                {[
                  "Business Context Ingestion -> 5 Targeted AI Cross-Questions",
                  "Locked ICP Blueprint -> Hybrid Verified Leads (MX + SMTP)",
                  "Custom Prompt Studio with per-prospect micro-enrichment",
                  "Round-robin Subdomain Rotation + SPF/DKIM/DMARC guardrails",
                  "Cursor-based IMAP sync that stops follow-ups the second they reply",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#14121B] bg-[#14EB9B] text-[#14121B]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                    <span className="font-medium">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 4: How It Works (Color-Blocked 6-Step Poster Storyboard) */}
      <section id="how-it-works" className="py-24 lg:py-32 poster-grid-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-2xl"
            >
              <div className="inline-flex items-center rounded-full border-2 border-[#14121B] bg-[#FF4D24] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]">
                HOW IT WORKS
              </div>
              <h2 className="mt-5 font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
                Six Steps From Website URL to Qualified Conversations
              </h2>
            </motion.div>
            <Button variant="outline" asChild>
              <Link href="/how-it-works">
                View Page &amp; Guide
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((step, idx) => (
              <motion.div
                key={step.num}
                initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.45,
                  delay: reduceMotion ? 0 : idx * 0.05,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group relative overflow-hidden rounded-2xl border-2 border-[#14121B] bg-white p-6 shadow-[5px_5px_0px_#14121B] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-1 hover:shadow-[8px_8px_0px_#14121B]"
              >
                <div className={`absolute inset-x-0 top-0 h-1.5 ${step.barBg}`} />
                <span
                  className={`mt-1 inline-flex items-center rounded-xl border-2 border-[#14121B] px-3 py-1 font-mono text-xs font-extrabold transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105 ${step.stampBg}`}
                >
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-lg font-extrabold text-[#14121B]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-[#4D4A5E] leading-relaxed">
                  {step.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Deep-Dive Feature Bento Grid */}
      <BentoFeaturesSection />

      {/* Section 6: Deliverability & Domain Protection Band (Midnight Void Poster) */}
      <section
        id="deliverability"
        className="py-24 lg:py-32 poster-void-grid text-[#FAF7F0] border-y-2 border-[#14121B]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-2xl"
            >
              <Badge variant="darkEmerald">
                <Activity className="h-3.5 w-3.5" strokeWidth={2} />
                Deliverability Shield
              </Badge>
              <h2 className="mt-4 font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#FAF7F0]">
                Built to Land in Primary, Not Spam.
              </h2>
              <p className="mt-3 text-base md:text-lg text-[#B8B3CC]">
                Sender reputation is engineered into every queue, lock, and DNS check by default.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href="/deliverability"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14EB9B] hover:text-[#FFD22B] underline underline-offset-4"
                >
                  Deliverability Page &amp; Guide &rarr;
                </Link>
                <Link
                  href="/dns-checker"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FFD22B] hover:text-white underline underline-offset-4"
                >
                  DNS Record Builder &rarr;
                </Link>
              </div>
            </motion.div>

            {/* Live DNS & Reputation Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 shrink-0">
              {DNS_TELEMETRY_CHIPS.map((chip) => (
                <div
                  key={chip.label}
                  className={`rounded-xl border px-3 py-2 font-mono text-[11px] font-bold flex items-center justify-between gap-3 ${chip.color}`}
                >
                  <span className="text-[#FAF7F0]/80">{chip.label}</span>
                  <span>{chip.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DELIVERABILITY_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.45,
                    delay: reduceMotion ? 0 : idx * 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group relative overflow-hidden rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-6 space-y-4 transition-all duration-150 hover:-translate-y-1 hover:border-[#FFD22B]"
                >
                  <div className={`absolute inset-x-0 top-0 h-1.5 ${pillar.accentBar}`} />
                  <div
                    className={`mt-1 inline-flex rounded-xl border-2 border-[#14121B] p-2.5 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3 ${pillar.iconBg}`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#FAF7F0]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#B8B3CC] leading-relaxed">
                    {pillar.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 7: Transparent Free-First Pricing */}
      <section id="pricing" className="py-24 lg:py-32 poster-cream-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="text-center max-w-2xl mx-auto"
          >
            <h2 className="font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
              Start at $0. Scale When Pipeline Prints.
            </h2>
            <p className="mt-3 text-base md:text-lg text-[#4D4A5E]">
              Bring your own subdomain inboxes and optional BYOK keys for unlimited volume with zero platform markup.
            </p>
            <div className="mt-4">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#4B2BFF] hover:text-[#D8310E] underline decoration-2 underline-offset-4"
              >
                Open Volume Estimator &amp; BYOK Pricing Guide &rarr;
              </Link>
            </div>
          </motion.div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-7 items-stretch">
            {PRICING_TIERS.map((tier, idx) => (
              <motion.div
                key={tier.name}
                initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.45,
                  delay: reduceMotion ? 0 : idx * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`relative rounded-3xl border-2 border-[#14121B] p-6 sm:p-8 flex flex-col justify-between transition-transform duration-150 hover:-translate-y-1 ${
                  tier.popular
                    ? "bg-[#FFFDF2] shadow-[9px_9px_0px_#FF4D24]"
                    : tier.dark
                    ? "bg-[#14121B] text-[#FAF7F0] shadow-[8px_8px_0px_#4B2BFF]"
                    : "bg-white shadow-[6px_6px_0px_#14121B]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`font-display text-xl font-extrabold ${
                        tier.dark ? "text-[#FAF7F0]" : "text-[#14121B]"
                      }`}
                    >
                      {tier.name}
                    </h3>
                    {tier.popular && <Badge variant="amber">Most Popular</Badge>}
                    {tier.dark && <Badge variant="darkCobalt">Multi-Client</Badge>}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span
                      className={`font-display text-4xl font-extrabold tracking-tight tabular-nums ${
                        tier.dark ? "text-[#FFD22B]" : "text-[#14121B]"
                      }`}
                    >
                      {tier.price}
                    </span>
                    <span
                      className={`text-sm font-medium ${
                        tier.dark ? "text-[#B8B3CC]" : "text-[#4D4A5E]"
                      }`}
                    >
                      {tier.period}
                    </span>
                  </div>
                  <p
                    className={`mt-3 text-sm ${
                      tier.dark ? "text-[#B8B3CC]" : "text-[#4D4A5E]"
                    }`}
                  >
                    {tier.desc}
                  </p>

                  <ul
                    className={`mt-6 space-y-3 border-t-2 pt-6 text-sm ${
                      tier.dark
                        ? "border-[#322E42] text-[#E7E3F3]"
                        : "border-[#14121B]/10 text-[#14121B]"
                    }`}
                  >
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            tier.dark ? "text-[#14EB9B]" : "text-[#055C42]"
                          }`}
                          strokeWidth={2.5}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Button
                    variant={tier.popular ? "default" : tier.dark ? "mint" : "outline"}
                    className="w-full"
                    size="lg"
                    asChild
                    onClick={() => trackEvent("pricing_tier_clicked", { tier: tier.name })}
                  >
                    <Link href={tier.href}>{tier.cta}</Link>
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Sections 8 & 9: FAQ + Final CTA + Footer */}
      <FaqAndFooter />
    </div>
  );
}
