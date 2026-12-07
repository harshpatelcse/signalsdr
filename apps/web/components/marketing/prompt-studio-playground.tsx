"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopySnippet } from "@/components/marketing/copy-snippet";

const DYNAMIC_VARIABLES = [
  {
    token: "{{first_name}}",
    sample: "Maya",
    desc: "Prospect's first name with safe fallback",
  },
  {
    token: "{{company_name}}",
    sample: "LatticeFlow",
    desc: "Target account organization name",
  },
  {
    token: "{{job_title}}",
    sample: "VP of Sales",
    desc: "Decision-maker role for framing",
  },
  {
    token: "{{company_summary}}",
    sample: "automated SOC2 evidence pipelines for fintech teams",
    desc: "Scraped directly from the prospect's site",
  },
  {
    token: "{{pain_point}}",
    sample: "juggling 4 outbound tools and risking main domain reputation",
    desc: "Extracted from your locked ICP Blueprint",
  },
  {
    token: "{{value_prop}}",
    sample: "subdomain-isolated AI outreach that verifies leads and stops on reply",
    desc: "Core offer positioning from ICP interview",
  },
  {
    token: "{{cta}}",
    sample: "Open to seeing two sample emails tailored to your Q2 target accounts?",
    desc: "Low-friction conversation opener",
  },
];

const STEP_PRESETS = [
  {
    id: "step-1",
    label: "Day 1 · Intro Email",
    delay: "Day 0",
    thread: "New Thread",
    prompt:
      "Write a concise plain-text email to {{first_name}} ({{job_title}} at {{company_name}}). Open by referencing {{company_summary}}. Connect it to {{pain_point}} and introduce {{value_prop}}. End with {{cta}}.",
    subject: "outbound workflow at {{company_name}}",
    preview:
      "Hi Maya,\n\nSaw LatticeFlow is scaling automated SOC2 evidence pipelines for fintech teams.\n\nMost VP of Sales leaders we talk to hate juggling 4 outbound tools and risking main domain reputation. We built subdomain-isolated AI outreach that verifies leads and stops on reply—so reps stay focused on live conversations.\n\nOpen to seeing two sample emails tailored to your Q2 target accounts?",
  },
  {
    id: "step-2",
    label: "Day 4 · Proof Follow-Up",
    delay: "+4 Days",
    thread: "In-Reply-To Thread",
    prompt:
      "Reply in-thread to {{first_name}} at {{company_name}}. Share one concrete metric on deliverability & zero manual follow-ups without repeating Step 1 verbatim.",
    subject: "Re: outbound workflow at {{company_name}}",
    preview:
      "Hi Maya — quick follow-up.\n\nWhen teams move outreach off their main domain onto verified subdomain rotation (20–30 sends/day with auto-pause above 5% bounces), bounce risk drops to near zero while replies route straight into one inbox.\n\nHappy to share a 90-second walkthrough if helpful for LatticeFlow?",
  },
  {
    id: "step-3",
    label: "Day 8 · Polite Breakup",
    delay: "+8 Days",
    thread: "In-Reply-To Thread",
    prompt:
      "Write a 2-sentence respectful breakup note for {{first_name}} assuming timing isn't right and leaving the door open.",
    subject: "Re: outbound workflow at {{company_name}}",
    preview:
      "Hi Maya — I'll stop circling back here so I don't clutter your inbox.\n\nIf automating verified outreach for LatticeFlow becomes a priority later this quarter, just reply anytime and I'll send those sample drafts over.",
  },
];

export function PromptStudioPlayground() {
  const [stepIdx, setStepIdx] = useState(0);
  const [customRule, setCustomRule] = useState(STEP_PRESETS[0].prompt);
  const [selectedVars, setSelectedVars] = useState<string[]>([
    "{{first_name}}",
    "{{company_summary}}",
    "{{value_prop}}",
    "{{cta}}",
  ]);

  const activeStep = STEP_PRESETS[stepIdx];

  function handleSelectStep(idx: number) {
    setStepIdx(idx);
    setCustomRule(STEP_PRESETS[idx].prompt);
  }

  function appendVariable(token: string) {
    setCustomRule((prev) => (prev.includes(token) ? prev : `${prev.trim()} ${token}`));
    setSelectedVars((prev) => (prev.includes(token) ? prev : [...prev, token]));
  }

  const wordCount = useMemo(() => {
    return activeStep.preview.trim().split(/\s+/).filter(Boolean).length;
  }, [activeStep.preview]);

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Interactive Prompt Sandbox */}
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-[#14121B]/10 pb-6">
            <div>
              <Badge variant="violet">
                <Sparkles className="h-3 w-3" />
                INTERACTIVE PROMPT SANDBOX
              </Badge>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-[#14121B]">
                Test Sequence Prompts &amp; Dynamic Variables
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {STEP_PRESETS.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleSelectStep(idx)}
                  className={`rounded-xl border-2 border-[#14121B] px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                    stepIdx === idx
                      ? "bg-[#14121B] text-[#FFD22B] shadow-[3px_3px_0px_#FF4D24]"
                      : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFF7D6]"
                  }`}
                >
                  {step.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Editor + Variables */}
            <div className="lg:col-span-6 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                  Click a Variable Chip to Insert
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {DYNAMIC_VARIABLES.map((v) => {
                    const used = customRule.includes(v.token) || selectedVars.includes(v.token);
                    return (
                      <button
                        key={v.token}
                        type="button"
                        onClick={() => appendVariable(v.token)}
                        title={v.desc}
                        className={`rounded-lg border-2 px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer ${
                          used
                            ? "border-[#14121B] bg-[#FFD22B] text-[#14121B] shadow-[2px_2px_0px_#14121B]"
                            : "border-[#14121B]/30 bg-[#FAF7F0] text-[#14121B] hover:border-[#4B2BFF]"
                        }`}
                      >
                        {v.token}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prompt-playground-input" className="text-xs font-bold text-[#14121B]">
                  Step Prompt Instruction ({activeStep.delay} · {activeStep.thread})
                </label>
                <textarea
                  id="prompt-playground-input"
                  rows={5}
                  value={customRule}
                  onChange={(e) => setCustomRule(e.target.value)}
                  className="w-full rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 font-mono text-xs leading-relaxed text-[#14121B] focus:outline-none focus:border-[#4B2BFF]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DYNAMIC_VARIABLES.slice(0, 4).map((v) => (
                  <div
                    key={v.token}
                    className="rounded-xl border border-[#14121B]/20 bg-[#FAF7F0] p-3 text-xs"
                  >
                    <p className="font-mono font-bold text-[#4B2BFF]">{v.token}</p>
                    <p className="mt-0.5 text-[#4D4A5E]">{v.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Rendered Output Card */}
            <div className="lg:col-span-6 rounded-2xl border-2 border-[#14121B] poster-void-grid p-5 sm:p-6 text-[#FAF7F0] flex flex-col justify-between gap-5 shadow-[6px_6px_0px_#4B2BFF]">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#322E42] pb-3">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#14EB9B]">
                    <Terminal className="h-3.5 w-3.5" />
                    PLAIN-TEXT OUTPUT PREVIEW
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant="darkMarigold">{wordCount} words</Badge>
                    <Badge variant="darkEmerald">0 Spam Triggers</Badge>
                  </div>
                </div>

                <div className="rounded-xl border border-[#363248] bg-[#12101A] px-3.5 py-2.5 font-mono text-xs text-[#B8B3CC]">
                  Subject:{" "}
                  <span className="text-[#FAF7F0] font-bold">
                    {activeStep.subject.replace("{{company_name}}", "LatticeFlow")}
                  </span>
                </div>

                <div className="rounded-xl border border-[#363248] bg-[#12101A] p-4 text-sm leading-relaxed text-[#FAF7F0] whitespace-pre-line">
                  {activeStep.preview}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#322E42] pt-4 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#14EB9B] font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Footer opt-out &amp; RFC 8058 header attached automatically
                </span>
                <Button variant="mint" size="sm" asChild>
                  <Link href="/campaigns">
                    Edit in Campaign Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Copyable Prompt Templates */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CopySnippet
            label="System Prompt · Anti-Slop Plain-Text Guardrails"
            language="prompt"
            content={`You are writing 1-to-1 plain-text B2B emails on behalf of a founder.\nConstraints:\n- Keep body under 85 words in 2-3 short paragraphs.\n- Never use 'Hope this finds you well', 'synergy', or exclamation marks.\n- Use {{company_summary}} as the factual opening hook.\n- End with one specific low-friction question from {{cta}}.`}
          />
          <CopySnippet
            label="User Prompt · Multi-Variable Personalization"
            language="prompt"
            content={`Recipient: {{first_name}}, {{job_title}} at {{company_name}}\nCompany Context: {{company_summary}}\nTarget Pain: {{pain_point}}\nOffer: {{value_prop}}\nCTA: {{cta}}\n\nWrite a natural, plain-text outreach message that reads like a peer-to-peer note.`}
          />
        </div>
      </div>
    </section>
  );
}
