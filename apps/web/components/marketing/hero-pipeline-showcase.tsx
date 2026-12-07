"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Globe, Lock, MailCheck, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ShowcaseScenario {
  id: string;
  label: string;
  sourceUrl: string;
  question: string;
  selectedBuyer: string;
  altBuyer: string;
  icpSummary: string;
  verifiedCount: string;
  subject: string;
  firstName: string;
  insight: string;
  draftBody: string;
  ctaLine: string;
  wordCount: string;
  primaryInbox: string;
  primaryQuota: string;
  secondaryInbox: string;
  secondaryQuota: string;
  replyAuthor: string;
  replyQuote: string;
  stopLabel: string;
}

const SHOWCASE_SCENARIOS: ShowcaseScenario[] = [
  {
    id: "lattice",
    label: "Maya · LatticeFlow",
    sourceUrl: "https://acmecloud.io/pricing",
    question: "Who approves outbound tooling in your target accounts?",
    selectedBuyer: "VP Sales / RevOps",
    altBuyer: "Founder",
    icpSummary: "US B2B SaaS · 20-200 FTE",
    verifiedCount: "48 Verified",
    subject: "outbound ramp at LatticeFlow",
    firstName: "Maya",
    insight: "hiring 3 AEs without SDR support",
    draftBody: "Most Series A teams burn 4 tools just to verify leads and protect domain health.",
    ctaLine: "Worth sharing how we spin up subdomain outreach in 10 minutes?",
    wordCount: "64 words",
    primaryInbox: "alex@tryacme.com",
    primaryQuota: "14 / 30",
    secondaryInbox: "alex@getacme.com",
    secondaryQuota: "12 / 30",
    replyAuthor: "Maya (LatticeFlow)",
    replyQuote: "Yes, send a calendar link for Thursday.",
    stopLabel: "Step 2 & Step 3 automatically cancelled",
  },
  {
    id: "metric",
    label: "David · MetricGrid",
    sourceUrl: "https://metricgrid.co/security",
    question: "What trigger makes a buyer reply in week one?",
    selectedBuyer: "Head of Growth",
    altBuyer: "CTO",
    icpSummary: "Fintech SaaS · Series A-B",
    verifiedCount: "62 Verified",
    subject: "SOC2 pipeline at MetricGrid",
    firstName: "David",
    insight: "launching EU enterprise compliance tier",
    draftBody: "Keeping main domain reputation isolated while running targeted founder outreach cuts bounce risk to zero.",
    ctaLine: "Open to a 90-second breakdown of our subdomain rotation?",
    wordCount: "58 words",
    primaryInbox: "sam@meetacme.com",
    primaryQuota: "11 / 30",
    secondaryInbox: "alex@tryacme.com",
    secondaryQuota: "15 / 30",
    replyAuthor: "David (MetricGrid)",
    replyQuote: "Curious about the DNS guardrails — Tuesday 2pm works.",
    stopLabel: "Follow-ups #2-#4 halted via In-Reply-To sync",
  },
  {
    id: "finops",
    label: "Priya · FinOpsHQ",
    sourceUrl: "https://finopshq.ai/customers",
    question: "Which proof point resonates most with CFO buyers?",
    selectedBuyer: "VP Finance / CFO",
    altBuyer: "Controller",
    icpSummary: "Cloud Infra · 50-500 FTE",
    verifiedCount: "39 Verified",
    subject: "cloud spend audit for FinOpsHQ",
    firstName: "Priya",
    insight: "expanding multi-cloud cost telemetry",
    draftBody: "Generic mail-merge blasts get filtered before CFOs ever see them; plain-text context lands in Primary.",
    ctaLine: "Can I send two sample emails tailored to your Q2 targets?",
    wordCount: "61 words",
    primaryInbox: "alex@getacme.com",
    primaryQuota: "13 / 30",
    secondaryInbox: "sam@meetacme.com",
    secondaryQuota: "10 / 30",
    replyAuthor: "Priya (FinOpsHQ)",
    replyQuote: "Please send the two samples over, looping in RevOps.",
    stopLabel: "Sequence paused · Tagged INTERESTED",
  },
];

export function HeroPipelineShowcase() {
  const [showRawPrompt, setShowRawPrompt] = useState(false);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const reduceMotion = useReducedMotion();
  const active = SHOWCASE_SCENARIOS[scenarioIdx];

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className="mt-12 rounded-3xl border-2 border-[#14121B] poster-void-grid p-4 sm:p-6 shadow-[10px_10px_0px_#4B2BFF]"
    >
      {/* Poster Print Chrome Bar + Interactive Prospect Switcher */}
      <div className="mb-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#322E42] pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#FF4D24] border border-[#FAF7F0]/30" />
            <span className="h-3 w-3 rounded-full bg-[#FFD22B] border border-[#FAF7F0]/30" />
            <span className="h-3 w-3 rounded-full bg-[#14EB9B] border border-[#FAF7F0]/30" />
          </div>
          <span className="rounded-md bg-[#1D1A27] border border-[#322E42] px-2.5 py-0.5 font-mono text-xs text-[#D8D3E8]">
            autonomous-pipeline · live-preview
          </span>
          <Badge variant="darkEmerald">
            <span className="h-1.5 w-1.5 rounded-full bg-[#14EB9B] animate-pulse" />
            Live Sync Active
          </Badge>
        </div>

        {/* Interactive Scenario Pills */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#363248] bg-[#161420] p-1">
          {SHOWCASE_SCENARIOS.map((sc, idx) => {
            const isSelected = idx === scenarioIdx;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScenarioIdx(idx)}
                className={`relative rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                  isSelected ? "text-[#14121B]" : "text-[#B8B3CC] hover:text-[#FAF7F0]"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="hero-prospect-pill"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-lg bg-[#FFD22B]"
                  />
                )}
                <span className="relative z-10">{sc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Animated Pipeline */}
      <AnimatePresence mode="wait">
        <motion.div
          key={active.id}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-left"
        >
          {/* Column 1: Business URL + AI Cross-Questions -> ICP Locked */}
          <div className="group rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden transition-colors hover:border-[#4B2BFF]">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#4B2BFF]" />
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                  <Globe className="h-3.5 w-3.5 text-[#FFD22B]" strokeWidth={1.8} />
                  01 · CONTEXT &amp; ICP
                </span>
                <Badge variant="darkEmerald">
                  <Lock className="h-3 w-3" strokeWidth={1.8} />
                  ICP Locked
                </Badge>
              </div>

              <div className="rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 font-mono text-xs text-[#FAF7F0] truncate">
                {active.sourceUrl}
              </div>

              <div className="space-y-2 text-xs">
                <div className="rounded-xl border border-[#363248] bg-[#161420] p-3">
                  <p className="font-mono text-[11px] text-[#FFD22B]">AI Cross-Question 3/5</p>
                  <p className="mt-1 font-semibold text-[#FAF7F0]">{active.question}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#4B2BFF] border border-[#8C78FF] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {active.selectedBuyer}
                    </span>
                    <span className="rounded-full bg-[#272336] border border-[#3D3752] px-2.5 py-0.5 text-[11px] text-[#B8B3CC]">
                      {active.altBuyer}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
              <span>Target: {active.icpSummary}</span>
              <span className="font-mono font-bold text-[#14EB9B] tabular-nums">{active.verifiedCount}</span>
            </div>
          </div>

          {/* Column 2: Personalized Cold Email Draft with JetBrains Mono variables */}
          <div className="group rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden transition-colors hover:border-[#FF4D24]">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#FF4D24]" />
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF4D24]" strokeWidth={1.8} />
                  02 · CUSTOM AI COPY
                </span>
                <button
                  type="button"
                  onClick={() => setShowRawPrompt((p) => !p)}
                  className="rounded-lg border border-[#14121B] bg-[#FFD22B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#14121B] hover:bg-[#FFE066] active:scale-[0.97] transition-all cursor-pointer"
                >
                  {showRawPrompt ? "Show Draft" : "Show Prompt"}
                </button>
              </div>

              <AnimatePresence mode="wait">
                {showRawPrompt ? (
                  <motion.div
                    key="raw-prompt"
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-xl border border-[#363248] bg-[#12101A] p-3.5 font-mono text-xs leading-relaxed text-[#E7E3F3] space-y-2"
                  >
                    <p>
                      Hook on{" "}
                      <span className="rounded bg-[#FF4D24]/25 border border-[#FF4D24]/50 px-1.5 py-0.5 text-[#FF8C70]">
                        {"{{company_insight}}"}
                      </span>{" "}
                      for{" "}
                      <span className="rounded bg-[#4B2BFF]/35 border border-[#8C78FF]/50 px-1.5 py-0.5 text-[#D8D0FF]">
                        {"{{first_name}}"}
                      </span>
                      .
                    </p>
                    <p>
                      Connect to{" "}
                      <span className="rounded bg-[#14EB9B]/20 border border-[#14EB9B]/45 px-1.5 py-0.5 text-[#14EB9B]">
                        {"{{value_prop}}"}
                      </span>{" "}
                      under 95 words. End with{" "}
                      <span className="rounded bg-[#FFD22B]/20 border border-[#FFD22B]/45 px-1.5 py-0.5 text-[#FFD22B]">
                        {"{{cta}}"}
                      </span>
                      .
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="rendered-draft"
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-xl border border-[#363248] bg-[#12101A] p-3.5 text-xs leading-relaxed text-[#E7E3F3] space-y-2"
                  >
                    <div className="border-b border-[#322E42] pb-2 font-mono text-[11px] text-[#B8B3CC]">
                      Subj: <span className="text-[#FAF7F0] font-semibold">{active.subject}</span>
                    </div>
                    <p>Hi {active.firstName},</p>
                    <p>
                      Noticed{" "}
                      <span className="rounded bg-[#FF4D24]/20 border border-[#FF4D24]/45 px-1 font-mono text-[11px] text-[#FF8C70]">
                        {`{{company_insight: ${active.insight}}}`}
                      </span>
                      . {active.draftBody}
                    </p>
                    <p className="text-[#FAF7F0]">{active.ctaLine}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
              <span>Plain-text · {active.wordCount}</span>
              <span className="font-mono font-bold text-[#14EB9B]">0 Spam Triggers</span>
            </div>
          </div>

          {/* Column 3: Subdomain Rotation + SPF/DKIM Pass + Reply Detected */}
          <div className="group rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden transition-colors hover:border-[#14EB9B]">
            <div className="absolute inset-x-0 top-0 h-1 bg-[#14EB9B]" />
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#14EB9B]" strokeWidth={1.8} />
                  03 · ROTATION &amp; STOP
                </span>
                <Badge variant="darkEmerald">SPF / DKIM Pass</Badge>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 text-xs">
                  <span className="font-mono text-[#FAF7F0]">{active.primaryInbox}</span>
                  <span className="text-[#14EB9B] font-mono font-bold tabular-nums">{active.primaryQuota}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 text-xs">
                  <span className="font-mono text-[#FAF7F0]">{active.secondaryInbox}</span>
                  <span className="text-[#FFD22B] font-mono font-bold tabular-nums">{active.secondaryQuota}</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#14EB9B]/45 bg-[#14EB9B]/12 p-3 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-[#14EB9B]">
                  <MailCheck className="h-3.5 w-3.5" strokeWidth={2} />
                  Reply Detected — Follow-up Stopped
                </div>
                <p className="text-[#FAF7F0]">
                  {active.replyAuthor}: &ldquo;{active.replyQuote}&rdquo;
                </p>
                <p className="font-mono text-[11px] text-[#14EB9B]">
                  {active.stopLabel}
                </p>
              </div>
            </div>

            <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#14EB9B]" strokeWidth={1.8} />
                Sticky thread active
              </span>
              <span className="font-mono font-bold text-[#FAF7F0]">0% Bounce</span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
