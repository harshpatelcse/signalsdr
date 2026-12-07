"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, Mail, MessageSquare, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const CHIP_OPTIONS = [
  { label: "Head of Growth", persona: "Head of Growth & Demand Gen", angle: "Pipeline velocity + reply lift" },
  { label: "Founder / CEO", persona: "Seed-Series A Founders", angle: "Replace 4 tools & save 8 hrs/wk" },
  { label: "VP of Sales", persona: "VP Sales & RevOps Leads", angle: "Subdomain protection + zero manual follow-ups" },
];

const VARIABLES = [
  "{{first_name}}",
  "{{company_summary}}",
  "{{pain_point}}",
  "{{cta}}",
];

export function BentoFeaturesSection() {
  const [selectedChip, setSelectedChip] = useState(0);
  const [activeVar, setActiveVar] = useState("{{company_summary}}");

  const activePersona = CHIP_OPTIONS[selectedChip];

  return (
    <section id="features" className="py-24 lg:py-32 poster-grid-bg border-t-2 border-[#14121B]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center rounded-full border-2 border-[#14121B] bg-[#14EB9B] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]">
            MODULAR POSTER SUITE
          </div>
          <h2 className="mt-5 font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
            Every Module Built to Work Together — Without Duct Tape
          </h2>
          <p className="mt-4 text-base md:text-lg text-[#4D4A5E] leading-relaxed">
            From raw business URLs to verified prospects, custom-engineered prompts, and inbox-safe follow-up sequences.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card 1 (lg:col-span-7) — Warm Marigold Poster Tile */}
          <div className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] bg-[#FFF7D6] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-6">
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
                    {CHIP_OPTIONS.map((chip, idx) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setSelectedChip(idx)}
                        className={`rounded-full px-3 py-1 text-xs font-bold border-2 border-[#14121B] transition-all cursor-pointer ${
                          selectedChip === idx
                            ? "bg-[#14121B] text-[#FFD22B] shadow-[2px_2px_0px_#FF4D24]"
                            : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFD22B]"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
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
                  <div className="space-y-2 text-xs pt-1">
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
                      <span className="font-mono font-semibold text-[#14121B]">Direct · Plain-text</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2 (lg:col-span-5) — Midnight Void Poster Tile */}
          <div className="lg:col-span-5 rounded-3xl border-2 border-[#14121B] bg-[#14121B] text-[#FAF7F0] p-6 sm:p-8 shadow-[6px_6px_0px_#FF4D24] flex flex-col justify-between gap-5">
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
                    Control every instruction and dynamic variable.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setActiveVar(v)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer ${
                      activeVar === v
                        ? "border-[#FF4D24] bg-[#FF4D24] text-[#14121B]"
                        : "border-[#363248] bg-[#1D1A27] text-[#D8D3E8] hover:border-[#FFD22B]"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-[#363248] bg-[#1D1A27] p-4 font-mono text-xs text-[#E7E3F3] leading-relaxed space-y-2">
                <p className="text-[#FFD22B]">{"// Prompt instruction"}</p>
                <p>
                  Open with a 1-line observation from{" "}
                  <span className="rounded bg-[#FF4D24] px-1.5 py-0.5 text-[#14121B] font-bold">
                    {activeVar}
                  </span>
                  . Keep total length under 95 words with one soft question CTA.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-3.5 text-xs text-[#E7E3F3]">
              <span className="font-bold text-[#14EB9B]">Live Preview:</span> &ldquo;Saw your rollout of SOC2 audit workflows for fintech teams — curious how your reps verify leads before outreach?&rdquo;
            </div>
          </div>

          {/* Card 3 (lg:col-span-5) — Electric Ultramarine Wash Poster Tile */}
          <div className="lg:col-span-5 rounded-3xl border-2 border-[#14121B] bg-[#EDE9FF] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-3">
                <div className="rounded-xl border-2 border-[#14121B] bg-[#4B2BFF] p-2.5 text-white shadow-[2px_2px_0px_#14121B]">
                  <ShieldCheck className="h-5 w-5" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-extrabold text-[#14121B]">
                    Subdomain Rotation &amp; Guard
                  </h3>
                  <p className="text-sm text-[#4D4A5E]">
                    Isolate sending volume with automatic DNS verification.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  { email: "alex@tryacme.com", used: 18, cap: 30, bar: "bg-[#4B2BFF]" },
                  { email: "alex@getacme.com", used: 16, cap: 30, bar: "bg-[#FF4D24]" },
                  { email: "sam@meetacme.com", used: 15, cap: 30, bar: "bg-[#055C42]" },
                ].map((box) => (
                  <div
                    key={box.email}
                    className="rounded-2xl border-2 border-[#14121B] bg-white p-3.5 shadow-[3px_3px_0px_#14121B] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#14121B]">{box.email}</span>
                      <Badge variant="emerald">SPF · DKIM · DMARC</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 rounded-full border border-[#14121B] bg-[#FAF7F0] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${box.bar}`}
                          style={{ width: `${(box.used / box.cap) * 100}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-bold text-[#14121B] tabular-nums">
                        {box.used}/{box.cap}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 4 (lg:col-span-7) — Vermilion Blush Poster Tile */}
          <div className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] bg-[#FFF0EB] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] flex flex-col justify-between gap-6">
            <div>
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

                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF0F3] p-4 shadow-[3px_3px_0px_#BE123C] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#BE123C]">DAY 8</span>
                    <XCircle className="h-4 w-4 text-[#BE123C]" strokeWidth={2} />
                  </div>
                  <p className="text-sm font-bold text-[#14121B]">Breakup Email</p>
                  <Badge variant="emerald">Cancelled — Replied</Badge>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#14121B] bg-[#14EB9B] p-4 shadow-[4px_4px_0px_#14121B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
