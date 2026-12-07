"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, Mail, MessageSquare, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const CHIP_OPTIONS = [
  { label: "Head of Growth", persona: "Head of Growth & Demand Gen", angle: "Pipeline velocity + reply lift" },
  { label: "Founder / CEO", persona: "Seed–Series A Founders", angle: "Replace 4 tools & save 8 hrs/wk" },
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
    <section id="features" className="py-24 lg:py-32 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
            Every Module Built to Work Together — Without Duct Tape
          </h2>
          <p className="mt-4 text-base md:text-lg text-slate-600 leading-relaxed">
            From raw business URLs to verified prospects, custom-engineered prompts, and inbox-safe follow-up sequences.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Card 1 (lg:col-span-7) — Interactive AI Cross-Questioning */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 border border-blue-100">
                  <MessageSquare className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-semibold text-slate-900">
                    Interactive AI Cross-Questioning
                  </h3>
                  <p className="text-sm text-slate-600">
                    Fills ICP blind spots with 4–7 sharp questions before writing a single email.
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Mini Chat UI */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    AI Interviewer · Q2 of 5
                  </div>
                  <p className="text-sm font-medium text-slate-900">
                    Who signs the check — Head of Growth or Founder?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CHIP_OPTIONS.map((chip, idx) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setSelectedChip(idx)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                          selectedChip === idx
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Locked ICP Blueprint Card */}
                <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      ICP_BLUEPRINT.json
                    </span>
                    <Badge variant="emerald">
                      <Lock className="h-3 w-3" strokeWidth={1.5} />
                      Locked
                    </Badge>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Buyer:</span>
                      <span className="font-semibold text-slate-900 text-right">{activePersona.persona}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Hook:</span>
                      <span className="font-medium text-blue-700 text-right">{activePersona.angle}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tone:</span>
                      <span className="font-mono text-slate-700">Direct · Plain-text</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2 (lg:col-span-5) — Custom AI Prompt Studio */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 border border-blue-100">
                  <Sparkles className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-semibold text-slate-900">
                    Custom AI Prompt Studio
                  </h3>
                  <p className="text-sm text-slate-600">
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
                    className={`rounded-md border px-2 py-1 font-mono text-xs font-medium transition-colors cursor-pointer ${
                      activeVar === v
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-700 leading-relaxed space-y-2">
                <p className="text-slate-400">{"// Prompt instruction"}</p>
                <p>
                  Open with a 1-line observation from{" "}
                  <span className="rounded bg-blue-100 px-1 py-0.5 text-blue-700 font-semibold">
                    {activeVar}
                  </span>
                  . Keep total length under 95 words with one soft question CTA.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Live Preview:</span> &ldquo;Saw your rollout of SOC2 audit workflows for fintech teams — curious how your reps verify leads before outreach?&rdquo;
            </div>
          </div>

          {/* Card 3 (lg:col-span-5) — Subdomain Rotation & Deliverability Guard */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 border border-blue-100">
                  <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-semibold text-slate-900">
                    Subdomain Rotation &amp; Guard
                  </h3>
                  <p className="text-sm text-slate-600">
                    Isolate sending volume with automatic DNS verification.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  { email: "alex@tryacme.com", used: 18, cap: 30 },
                  { email: "alex@getacme.com", used: 16, cap: 30 },
                  { email: "sam@meetacme.com", used: 15, cap: 30 },
                ].map((box) => (
                  <div
                    key={box.email}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-slate-800">{box.email}</span>
                      <Badge variant="emerald">SPF · DKIM · DMARC</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${(box.used / box.cap) * 100}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs text-slate-600">
                        {box.used}/{box.cap}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 4 (lg:col-span-7) — Smart Interval Follow-Ups & Auto-Stop */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 border border-blue-100">
                  <Mail className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="font-display text-lg md:text-xl font-semibold text-slate-900">
                    Smart Interval Follow-Ups &amp; Auto-Stop
                  </h3>
                  <p className="text-sm text-slate-600">
                    Cursor-based IMAP polling detects replies and cancels queued steps instantly.
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">DAY 1</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" strokeWidth={1.5} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">Intro Email</p>
                  <p className="text-xs text-slate-600">Sent via alex@tryacme.com</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">DAY 4</span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" strokeWidth={1.5} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">Proof Follow-Up</p>
                  <p className="text-xs text-slate-600">Threaded under In-Reply-To</p>
                </div>

                <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">DAY 8</span>
                    <XCircle className="h-4 w-4 text-red-500" strokeWidth={1.5} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">Breakup Email</p>
                  <Badge variant="emerald">Cancelled — Replied</Badge>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="emerald">Unified Reply Inbox</Badge>
                  <span className="font-mono text-xs text-slate-500">2 mins ago</span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-900">
                  &ldquo;Happy to review a quick 2-min walkthrough — let&apos;s connect Tuesday at 11am EST.&rdquo;
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-emerald-700">
                Sequence Halted
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
