"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const PIPELINE_STAGES = [
  {
    num: "01",
    title: "Business Context Ingestion",
    subtitle: "URL Scraper · Raw Pitch · PDF/DOCX",
    input: "https://acmecloud.io or uploaded pitch deck (up to 10 MB)",
    engine: "Async HTML/document extractor + LLM structured context summarizer",
    output: "Structured business summary, core offer, proof points & differentiators",
    accent: "bg-[#FF4D24] text-[#14121B]",
    borderAccent: "border-[#FF4D24]",
  },
  {
    num: "02",
    title: "5-Question AI Cross-Interview",
    subtitle: "Interactive ICP Refinement",
    input: "5 targeted cross-questions with one-click answer chips",
    engine: "Context-aware question synthesis + ICP Blueprint compiler",
    output: "Locked ICP_BLUEPRINT.json (personas, industries, size, geos, CTA)",
    accent: "bg-[#FFD22B] text-[#14121B]",
    borderAccent: "border-[#FFD22B]",
  },
  {
    num: "03",
    title: "Lead Discovery & MX/SMTP Verification",
    subtitle: "Auto-Discover · Seed Domains · CSV Upload",
    input: "Locked ICP queries, seed domains, or any B2B CSV lead file",
    engine: "dnspython MX lookup + port-25 SMTP RCPT catch-all probe + suppression filter",
    output: "Verified leads tagged VALID, CATCH_ALL, INVALID, or UNREACHABLE",
    accent: "bg-[#14EB9B] text-[#14121B]",
    borderAccent: "border-[#14EB9B]",
  },
  {
    num: "04",
    title: "Custom Prompt Studio & Micro-Enrichment",
    subtitle: "Per-Prospect Plain-Text Copy",
    input: "System rules + custom prompt with {{company_summary}} & {{value_prop}}",
    engine: "Per-company website micro-enrichment + BYOK / free LLM waterfall",
    output: "Unique plain-text drafts (<95 words) across Day 1, Day 4 & Day 8",
    accent: "bg-[#4B2BFF] text-white",
    borderAccent: "border-[#4B2BFF]",
  },
  {
    num: "05",
    title: "Subdomain Rotation & Guarded Dispatch",
    subtitle: "Brevo · Resend · Gmail OAuth · Zoho · Custom SMTP",
    input: "Assigned active inboxes with verified SPF, DKIM & DMARC records",
    engine: "Round-robin scheduler, daily caps (20–30/day), human jitter & >5% bounce pause",
    output: "Primary-inbox delivery with RFC 8058 one-click unsubscribe headers",
    accent: "bg-[#FF8C70] text-[#14121B]",
    borderAccent: "border-[#FF8C70]",
  },
  {
    num: "06",
    title: "Cursor IMAP Sync & Auto-Stop on Reply",
    subtitle: "Unified Reply Inbox",
    input: "Incoming responses matched by In-Reply-To & References headers",
    engine: "Classifier separates REPLY, OOO, UNSUBSCRIBE & BOUNCE automatically",
    output: "Instant cancellation of queued follow-ups on real replies or opt-outs",
    accent: "bg-[#14121B] text-[#FFD22B]",
    borderAccent: "border-[#14EB9B]",
  },
];

export function HowItWorksInteractive() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const current = PIPELINE_STAGES[selectedIdx];

  return (
    <>
      {/* Interactive 6-Stage Explorer */}
      <section className="py-16 lg:py-24 poster-cream-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="cobalt">INTERACTIVE ARCHITECTURE</Badge>
            <h2 className="mt-4 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[#14121B]">
              Inspect Every Stage of the Autonomous Pipeline
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#4D4A5E]">
              Click any step below to inspect its exact inputs, worker engine, and output artifacts.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              {PIPELINE_STAGES.map((stage, idx) => {
                const active = idx === selectedIdx;
                return (
                  <button
                    key={stage.num}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`w-full text-left rounded-2xl border-2 border-[#14121B] p-4 transition-all cursor-pointer flex items-center gap-3.5 ${
                      active
                        ? "bg-[#14121B] text-[#FAF7F0] shadow-[5px_5px_0px_#FF4D24]"
                        : "bg-white text-[#14121B] hover:bg-[#FFF7D6] shadow-[3px_3px_0px_#14121B]"
                    }`}
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#14121B] font-mono text-xs font-extrabold ${stage.accent}`}
                    >
                      {stage.num}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm sm:text-base font-extrabold truncate">
                        {stage.title}
                      </p>
                      <p
                        className={`text-xs truncate ${
                          active ? "text-[#B8B3CC]" : "text-[#4D4A5E]"
                        }`}
                      >
                        {stage.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] poster-void-grid p-6 sm:p-8 text-[#FAF7F0] shadow-[8px_8px_0px_#4B2BFF]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#322E42] pb-5">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#FAF7F0]/30 font-mono text-sm font-extrabold ${current.accent}`}
                  >
                    {current.num}
                  </span>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-[#FFD22B]">
                      {current.subtitle}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                      {current.title}
                    </h3>
                  </div>
                </div>
                <Badge variant="darkEmerald">Stage {current.num} of 06</Badge>
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-4">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFD22B]">
                    01 · Input Trigger
                  </p>
                  <p className="mt-1.5 text-sm text-[#FAF7F0] font-medium">{current.input}</p>
                </div>

                <div className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-4">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF8C70]">
                    02 · Execution Engine
                  </p>
                  <p className="mt-1.5 text-sm text-[#FAF7F0] font-medium">{current.engine}</p>
                </div>

                <div className="rounded-2xl border border-[#14EB9B]/45 bg-[#14EB9B]/10 p-4">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#14EB9B]">
                    03 · Verified Output
                  </p>
                  <p className="mt-1.5 text-sm text-white font-semibold">{current.output}</p>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-[#322E42] flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-xs text-[#B8B3CC]">
                  Isolated via PostgreSQL 16 RLS · Async ARQ + Redis Queues
                </span>
                <Button variant="mint" size="sm" asChild>
                  <Link href="/guides/how-it-works">
                    Follow Step {current.num} in Guide
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two Execution Modes: 1-Click Autopilot vs Guided Studio */}
      <section className="py-16 lg:py-24 poster-grid-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[#14121B]">
              Two Ways to Run Your Outbound Engine
            </h2>
            <p className="mt-3 text-base text-[#4D4A5E]">
              Move fast with 1-Click Autopilot or inspect every prompt, lead, and sequence delay manually.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-3xl border-2 border-[#14121B] bg-[#FFF7D6] p-7 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex rounded-xl border-2 border-[#14121B] bg-[#FFD22B] p-2.5 text-[#14121B]">
                  <Zap className="h-5 w-5" />
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#14121B]">
                  1-Click Autopilot Mode
                </h3>
                <p className="text-sm text-[#4D4A5E] leading-relaxed">
                  Paste your website URL or pitch on the dashboard. SignalSDR ingests context, auto-answers cross-questions using smart suggestions, locks your ICP, discovers &amp; verifies leads, drafts emails, and schedules sending automatically.
                </p>
                <ul className="space-y-2 text-sm text-[#14121B] font-medium">
                  {[
                    "Best for validating a new ICP in under 5 minutes",
                    "Runs end-to-end inside /dashboard",
                    "Produces a full campaign editable anytime in Campaign Studio",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#055C42]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button asChild>
                <Link href="/dashboard">
                  Open 1-Click Autopilot
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="rounded-3xl border-2 border-[#14121B] bg-white p-7 shadow-[6px_6px_0px_#4B2BFF] flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex rounded-xl border-2 border-[#14121B] bg-[#4B2BFF] p-2.5 text-white">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#14121B]">
                  Guided Studio Workflow
                </h3>
                <p className="text-sm text-[#4D4A5E] leading-relaxed">
                  Answer the 5 AI cross-questions yourself, fine-tune `ICP_BLUEPRINT.json`, upload a curated CSV or seed domain list, customize System &amp; User Prompts, and inspect every draft before clicking Launch.
                </p>
                <ul className="space-y-2 text-sm text-[#14121B] font-medium">
                  {[
                    "Full control over buyer titles, geographies & exclusions",
                    "Custom AI Prompt Studio with live sample preview",
                    "Granular inbox selection, send windows & follow-up delays",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#4B2BFF]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button variant="violet" asChild>
                <Link href="/icp-interview">
                  Explore Guided ICP Interview
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          {/* 4 Isolated Async Queues Strip */}
          <div className="mt-10 rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#14121B]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#4B2BFF]">
                  UNDER THE HOOD
                </p>
                <h3 className="mt-1 font-display text-xl font-extrabold text-[#14121B]">
                  4 Isolated Worker Queues Keep Sending Predictable
                </h3>
              </div>
              <Badge variant="emerald">ARQ + Redis 7 + PostgreSQL 16</Badge>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { name: "q_realtime", icon: Globe, desc: "URL scraping, PDF/DOCX extraction & ICP synthesis" },
                { name: "q_enrichment", icon: Sparkles, desc: "Lead discovery, MX lookup & SMTP RCPT probes" },
                { name: "q_llm_batch", icon: Cpu, desc: "Parallel prompt personalization via LLM waterfall" },
                { name: "q_mail_io", icon: MailCheck, desc: "Guarded SMTP/Gmail dispatch & cursor IMAP sync" },
              ].map((q) => {
                const Icon = q.icon;
                return (
                  <div
                    key={q.name}
                    className="rounded-2xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-4 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-[#FF4D24]" />
                      <span className="font-mono text-xs font-extrabold text-[#14121B]">{q.name}</span>
                    </div>
                    <p className="text-xs text-[#4D4A5E] leading-relaxed">{q.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
