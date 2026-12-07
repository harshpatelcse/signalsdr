"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MessageSquare,
  RotateCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

const CHIP_OPTIONS = [
  {
    label: "Head of Growth",
    persona: "Head of Growth & Demand Gen",
    angle: "Pipeline velocity + reply lift",
    tone: "Sharp · Data-backed",
  },
  {
    label: "Founder / CEO",
    persona: "Seed-Series A Founders",
    angle: "Replace 4 tools & save 8 hrs/wk",
    tone: "Direct · Plain-text",
  },
  {
    label: "VP of Sales",
    persona: "VP Sales & RevOps Leads",
    angle: "Subdomain protection + zero manual follow-ups",
    tone: "Concise · ROI-first",
  },
];

const VARIABLES = [
  {
    token: "{{first_name}}",
    instruction: "Greet by first name naturally without generic fluff",
    previewPrefix: '"Hi ',
    previewHighlight: "Maya",
    previewSuffix: ' — noticed LatticeFlow just opened 3 AE roles without adding SDR headcount."',
  },
  {
    token: "{{company_summary}}",
    instruction: "Open with a 1-line observation from",
    previewPrefix: '"Saw your rollout of ',
    previewHighlight: "SOC2 audit workflows for fintech teams",
    previewSuffix: ' — curious how your reps verify leads before outreach?"',
  },
  {
    token: "{{pain_point}}",
    instruction: "Tie directly to their core bottleneck around",
    previewPrefix: '"Most teams hit a wall when ',
    previewHighlight: "bounces from unverified lists hurt primary domain inbox placement",
    previewSuffix: ' — we isolate that across subdomain rotation."',
  },
  {
    token: "{{cta}}",
    instruction: "Keep under 95 words and close softly using",
    previewPrefix: '"Happy to share a 90-second Loom of the setup — ',
    previewHighlight: "worth sending over for Thursday?",
    previewSuffix: '"',
  },
];

const INITIAL_BOXES = [
  { email: "alex@tryacme.com", used: 18, cap: 30, bar: "bg-[#4B2BFF]" },
  { email: "alex@getacme.com", used: 16, cap: 30, bar: "bg-[#FF4D24]" },
  { email: "sam@meetacme.com", used: 15, cap: 30, bar: "bg-[#055C42]" },
];

export function BentoFeaturesSection() {
  const reduceMotion = useReducedMotion();
  const [selectedChip, setSelectedChip] = useState(0);
  const [activeVarIdx, setActiveVarIdx] = useState(1);
  const [boxes, setBoxes] = useState(INITIAL_BOXES);
  const [rotationCursor, setRotationCursor] = useState(0);
  const [replySimulated, setReplySimulated] = useState(true);

  const activePersona = CHIP_OPTIONS[selectedChip];
  const activeVar = VARIABLES[activeVarIdx];

  function handleSimulateSend() {
    const nextIdx = (rotationCursor + 1) % boxes.length;
    setBoxes((prev) =>
      prev.map((b, i) =>
        i === nextIdx ? { ...b, used: b.used >= b.cap ? 1 : b.used + 1 } : b
      )
    );
    setRotationCursor(nextIdx);
  }

  return (
    <section id="features" className="py-24 lg:py-32 poster-grid-bg border-t-2 border-[#14121B]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl"
        >
          <div className="inline-flex items-center rounded-full border-2 border-[#14121B] bg-[#14EB9B] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]">
            MODULAR POSTER SUITE
          </div>
          <h2 className="mt-5 font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
            Every Module Built to Work Together — Without Duct Tape
          </h2>
          <p className="mt-4 text-base md:text-lg text-[#4D4A5E] leading-relaxed">
            From raw business URLs to verified prospects, custom-engineered prompts, and inbox-safe follow-up sequences.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold">
            <Link
              href="/icp-interview"
              className="text-[#4B2BFF] hover:text-[#D8310E] underline decoration-2 underline-offset-4"
            >
              ICP Interview Page &amp; Guide &rarr;
            </Link>
            <Link
              href="/prompt-studio"
              className="text-[#4B2BFF] hover:text-[#D8310E] underline decoration-2 underline-offset-4"
            >
              Prompt Studio Sandbox &rarr;
            </Link>
          </div>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card 1 (lg:col-span-7) — Warm Marigold Poster Tile */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] bg-[#FFF7D6] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-6"
          >
            <div>
              <div className="flex items-center gap-3">
                <div className="rounded-xl border-2 border-[#14121B] bg-[#FFD22B] p-2.5 text-[#14121B] shadow-[2px_2px_0px_#14121B]">
                  <MessageSquare className="h-5 w-5" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-extrabold text-[#14121B]">
                    Interactive AI Cross-Questioning
                  </h3>
                  <p className="text-sm text-[#4D4A5E]">
                    Fills ICP blind spots with 4-7 sharp questions before writing a single email.
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Mini Chat UI */}
                <div className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[4px_4px_0px_#14121B] space-y-3">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D8310E]">
                    AI Interviewer · Q2 of 5
                  </div>
                  <p className="text-sm font-bold text-[#14121B]">
                    Who signs the check — Head of Growth or Founder?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CHIP_OPTIONS.map((chip, idx) => {
                      const active = selectedChip === idx;
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => setSelectedChip(idx)}
                          className={`relative rounded-full px-3 py-1 text-xs font-bold border-2 border-[#14121B] transition-colors cursor-pointer ${
                            active
                              ? "text-[#FFD22B]"
                              : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFD22B]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="bento-icp-chip"
                              transition={{ type: "spring", stiffness: 360, damping: 28 }}
                              className="absolute inset-0 rounded-full bg-[#14121B]"
                            />
                          )}
                          <span className="relative z-10">{chip.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Locked ICP Blueprint Card */}
                <div className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[4px_4px_0px_#14EB9B] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#4D4A5E]">
                      ICP_BLUEPRINT.json
                    </span>
                    <Badge variant="emerald">
                      <Lock className="h-3 w-3" strokeWidth={2} />
                      Locked
                    </Badge>
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activePersona.label}
                      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-2 text-xs pt-1"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="text-[#4D4A5E]">Buyer:</span>
                        <span className="font-bold text-[#14121B] text-right">{activePersona.persona}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#4D4A5E]">Hook:</span>
                        <span className="font-bold text-[#4B2BFF] text-right">{activePersona.angle}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#4D4A5E]">Tone:</span>
                        <span className="font-mono font-semibold text-[#14121B]">{activePersona.tone}</span>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Card 2 (lg:col-span-5) — Midnight Void Poster Tile */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 rounded-3xl border-2 border-[#14121B] bg-[#14121B] text-[#FAF7F0] p-6 sm:p-8 shadow-[6px_6px_0px_#FF4D24] flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-center gap-3">
                <div className="rounded-xl border-2 border-[#FAF7F0]/25 bg-[#FF4D24] p-2.5 text-[#14121B]">
                  <Sparkles className="h-5 w-5" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-extrabold text-[#FAF7F0]">
                    Custom AI Prompt Studio
                  </h3>
                  <p className="text-sm text-[#B8B3CC]">
                    Click any token to inspect its live prompt output.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {VARIABLES.map((v, idx) => {
                  const active = activeVarIdx === idx;
                  return (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => setActiveVarIdx(idx)}
                      className={`relative rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? "border-[#FF4D24] text-[#14121B]"
                          : "border-[#363248] bg-[#1D1A27] text-[#D8D3E8] hover:border-[#FFD22B]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bento-var-pill"
                          transition={{ type: "spring", stiffness: 380, damping: 28 }}
                          className="absolute inset-0 rounded-md bg-[#FF4D24]"
                        />
                      )}
                      <span className="relative z-10">{v.token}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-[#363248] bg-[#1D1A27] p-4 font-mono text-xs text-[#E7E3F3] leading-relaxed space-y-2">
                <p className="text-[#FFD22B]">{"// Prompt instruction"}</p>
                <p>
                  {activeVar.instruction}{" "}
                  <span className="rounded bg-[#FF4D24] px-1.5 py-0.5 text-[#14121B] font-bold">
                    {activeVar.token}
                  </span>
                  . Keep total length under 95 words.
                </p>
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeVar.token}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-3.5 text-xs text-[#E7E3F3]"
              >
                <span className="font-bold text-[#14EB9B]">Live Preview:</span>{" "}
                {activeVar.previewPrefix}
                <span className="rounded bg-[#FFD22B]/20 px-1 font-semibold text-[#FFD22B]">
                  {activeVar.previewHighlight}
                </span>
                {activeVar.previewSuffix}
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Card 3 (lg:col-span-5) — Electric Ultramarine Wash Poster Tile */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 rounded-3xl border-2 border-[#14121B] bg-[#EDE9FF] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border-2 border-[#14121B] bg-[#4B2BFF] p-2.5 text-white shadow-[2px_2px_0px_#14121B]">
                    <ShieldCheck className="h-5 w-5" strokeWidth={2} />
                  </div>
                  <div>
                    <h3 className="font-display text-lg md:text-xl font-extrabold text-[#14121B]">
                      Subdomain Rotation &amp; Guard
                    </h3>
                    <p className="text-sm text-[#4D4A5E]">
                      Isolate sending volume with automatic DNS checks.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {boxes.map((box, idx) => {
                  const isCurrent = rotationCursor === idx;
                  const pct = Math.min(box.used / box.cap, 1);
                  return (
                    <motion.div
                      key={box.email}
                      animate={isCurrent ? { scale: 1.015 } : { scale: 1 }}
                      transition={{ type: "spring", stiffness: 320, damping: 24 }}
                      className={`rounded-2xl border-2 bg-white p-3.5 space-y-2 transition-shadow ${
                        isCurrent
                          ? "border-[#4B2BFF] shadow-[4px_4px_0px_#4B2BFF]"
                          : "border-[#14121B] shadow-[3px_3px_0px_#14121B]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#14121B] flex items-center gap-2">
                          {box.email}
                          {isCurrent && (
                            <span className="rounded bg-[#FFD22B] border border-[#14121B] px-1.5 py-0.5 text-[10px] font-extrabold text-[#14121B]">
                              NEXT
                            </span>
                          )}
                        </span>
                        <Badge variant="emerald">SPF · DKIM · DMARC</Badge>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-2.5 flex-1 rounded-full border border-[#14121B] bg-[#FAF7F0] overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: pct }}
                            animate={{ scaleX: pct }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                            className={`h-full w-full origin-left rounded-full ${box.bar}`}
                          />
                        </div>
                        <span className="font-mono text-xs font-bold text-[#14121B] tabular-nums">
                          {box.used}/{box.cap}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSimulateSend}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#14121B] bg-white px-4 py-2 text-xs font-extrabold text-[#14121B] shadow-[3px_3px_0px_#14121B] hover:bg-[#FFD22B] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-180" />
              Simulate Round-Robin Send
            </button>
          </motion.div>

          {/* Card 4 (lg:col-span-7) — Vermilion Blush Poster Tile */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] bg-[#FFF0EB] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-6"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border-2 border-[#14121B] bg-[#FF4D24] p-2.5 text-[#14121B] shadow-[2px_2px_0px_#14121B]">
                    <Mail className="h-5 w-5" strokeWidth={2} />
                  </div>
                  <div>
                    <h3 className="font-display text-lg md:text-xl font-extrabold text-[#14121B]">
                      Smart Interval Follow-Ups &amp; Auto-Stop
                    </h3>
                    <p className="text-sm text-[#4D4A5E]">
                      Cursor-based IMAP polling detects replies and cancels queued steps instantly.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReplySimulated((r) => !r)}
                  className="rounded-xl border-2 border-[#14121B] bg-white px-3 py-1.5 text-xs font-extrabold text-[#14121B] shadow-[2px_2px_0px_#14121B] hover:bg-[#FFD22B] active:scale-[0.98] transition-all cursor-pointer"
                >
                  {replySimulated ? "Reset to Queued" : "Simulate Reply"}
                </button>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[3px_3px_0px_#14121B] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#4B2BFF]">DAY 1</span>
                    <CheckCircle2 className="h-4 w-4 text-[#055C42]" strokeWidth={2} />
                  </div>
                  <p className="text-sm font-bold text-[#14121B]">Intro Email</p>
                  <p className="text-xs text-[#4D4A5E]">Sent via alex@tryacme.com</p>
                </div>

                <div className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[3px_3px_0px_#14121B] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#4B2BFF]">DAY 4</span>
                    <CheckCircle2 className="h-4 w-4 text-[#055C42]" strokeWidth={2} />
                  </div>
                  <p className="text-sm font-bold text-[#14121B]">Proof Follow-Up</p>
                  <p className="text-xs text-[#4D4A5E]">Threaded under In-Reply-To</p>
                </div>

                <div
                  className={`rounded-2xl border-2 border-[#14121B] p-4 space-y-1.5 transition-colors ${
                    replySimulated
                      ? "bg-[#FFF0F3] shadow-[3px_3px_0px_#BE123C]"
                      : "bg-white shadow-[3px_3px_0px_#14121B]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs font-bold ${
                        replySimulated ? "text-[#BE123C]" : "text-[#4B2BFF]"
                      }`}
                    >
                      DAY 8
                    </span>
                    {replySimulated ? (
                      <XCircle className="h-4 w-4 text-[#BE123C]" strokeWidth={2} />
                    ) : (
                      <Clock className="h-4 w-4 text-[#4B2BFF]" strokeWidth={2} />
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#14121B]">Breakup Email</p>
                  <Badge variant={replySimulated ? "emerald" : "amber"}>
                    {replySimulated ? "Cancelled — Replied" : "Queued in Window"}
                  </Badge>
                </div>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {replySimulated ? (
                <motion.div
                  key="reply-banner"
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ type: "spring", stiffness: 320, damping: 26 }}
                  className="rounded-2xl border-2 border-[#14121B] bg-[#14EB9B] p-4 shadow-[4px_4px_0px_#14121B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="ink">Unified Reply Inbox</Badge>
                      <span className="font-mono text-xs font-bold text-[#14121B]/80">2 mins ago</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#14121B]">
                      &ldquo;Happy to review a quick 2-min walkthrough — let&apos;s connect Tuesday at 11am EST.&rdquo;
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border-2 border-[#14121B] bg-white px-2.5 py-1 font-mono text-xs font-extrabold text-[#14121B]">
                    Sequence Halted
                  </span>
                </motion.div>
              ) : (
                <motion.div
                  key="waiting-banner"
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[4px_4px_0px_#14121B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="amber">IMAP Polling Active</Badge>
                      <span className="font-mono text-xs font-bold text-[#4D4A5E]">Every 5 min</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#14121B]">
                      Step 3 stays queued in schedule window until prospect replies or opts out.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border-2 border-[#14121B] bg-[#FFF7D6] px-2.5 py-1 font-mono text-xs font-extrabold text-[#14121B]">
                    Waiting for Reply
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
