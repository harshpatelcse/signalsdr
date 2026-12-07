"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Globe, Lock, MessageSquare, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const SIM_QUESTIONS = [
  {
    id: "q1",
    label: "Q1 · Buyer Persona",
    question: "Who signs off on new outbound tooling in your target accounts?",
    why: "Locks job-title filters for lead discovery and personalizes seniority framing.",
    chips: ["Head of Growth", "VP of Sales / RevOps", "Seed–Series A Founder"],
  },
  {
    id: "q2",
    label: "Q2 · Target Industry",
    question: "Which B2B verticals convert fastest on your offer today?",
    why: "Focuses query generation on proven segments instead of generic industry blasts.",
    chips: ["B2B SaaS", "Fintech & Compliance", "DevTools / Cloud Infra"],
  },
  {
    id: "q3",
    label: "Q3 · Company Headcount",
    question: "What employee range matches your ideal buying committee?",
    why: "Prevents pitching enterprise workflows to solo founders or SMB offers to Fortune 500s.",
    chips: ["10–50 FTE", "20–200 FTE", "50–500 FTE"],
  },
  {
    id: "q4",
    label: "Q4 · Core Pain Hook",
    question: "What costly frustration triggers a reply within 7 days?",
    why: "Injected directly into {{pain_point}} and {{value_prop}} inside Prompt Studio.",
    chips: [
      "Paying $300+/mo across 4 disconnected tools",
      "Main domain spam risk & high bounce rates",
      "Low replies from generic mail-merge copy",
    ],
  },
  {
    id: "q5",
    label: "Q5 · Primary CTA",
    question: "What low-friction next step works best in Email #1?",
    why: "Plain-text soft questions outperform hard calendar links on cold first touches.",
    chips: [
      "Send 2 tailored sample drafts",
      "12-min architecture walkthrough",
      "Share interactive deliverability audit",
    ],
  },
];

export function IcpInterviewPreview() {
  const [activeQ, setActiveQ] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({
    q1: "Head of Growth",
    q2: "B2B SaaS",
    q3: "20–200 FTE",
    q4: "Main domain spam risk & high bounce rates",
    q5: "Send 2 tailored sample drafts",
  });

  const q = SIM_QUESTIONS[activeQ];

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        {/* 3 Context Ingestion Modes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: Globe,
              title: "Website URL Scraper",
              desc: "Paste one or more URLs (homepage, /pricing, /customers). Async HTML ingestion extracts positioning, proof points, and buyer signals.",
              bg: "bg-[#FFF7D6]",
              iconBg: "bg-[#FFD22B]",
            },
            {
              icon: FileText,
              title: "Raw Pitch & Notes",
              desc: "Drop bullet points on niche segments, objection handlers, or new launches not yet published on your marketing site.",
              bg: "bg-[#EDE9FF]",
              iconBg: "bg-[#4B2BFF] text-white",
            },
            {
              icon: Upload,
              title: "PDF / DOCX Decks",
              desc: "Upload outbound playbooks, sales decks, or one-pagers (up to 10 MB) to anchor the AI interviewer in real internal messaging.",
              bg: "bg-[#E2FCEF]",
              iconBg: "bg-[#14EB9B]",
            },
          ].map((mode) => {
            const Icon = mode.icon;
            return (
              <div
                key={mode.title}
                className={`rounded-3xl border-2 border-[#14121B] ${mode.bg} p-6 shadow-[5px_5px_0px_#14121B] space-y-3`}
              >
                <div className={`inline-flex rounded-xl border-2 border-[#14121B] p-2.5 ${mode.iconBg}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#14121B]">{mode.title}</h2>
                <p className="text-sm text-[#4D4A5E] leading-relaxed">{mode.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Interactive Cross-Questioning Simulator */}
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#14121B]/10 pb-5">
            <div>
              <Badge variant="amber">
                <MessageSquare className="h-3 w-3" />
                INTERACTIVE 5-QUESTION SIMULATOR
              </Badge>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-[#14121B]">
                Preview How AI Locks Your ICP Blueprint
              </h2>
            </div>
            <Button asChild>
              <Link href="/onboarding">
                Launch Live ICP Interview
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap gap-2">
                {SIM_QUESTIONS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveQ(idx)}
                    className={`rounded-xl border-2 border-[#14121B] px-3 py-1.5 font-mono text-xs font-bold transition-all cursor-pointer ${
                      activeQ === idx
                        ? "bg-[#14121B] text-[#FFD22B] shadow-[2px_2px_0px_#FF4D24]"
                        : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFF7D6]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-5 space-y-4">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D8310E]">
                  {q.label}
                </p>
                <h3 className="font-display text-xl font-extrabold text-[#14121B]">{q.question}</h3>
                <p className="text-xs font-medium text-[#4D4A5E]">{q.why}</p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {q.chips.map((chip) => {
                    const selected = answers[q.id] === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: chip }))}
                        className={`rounded-full border-2 border-[#14121B] px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          selected
                            ? "bg-[#4B2BFF] text-white shadow-[3px_3px_0px_#14121B]"
                            : "bg-white text-[#14121B] hover:bg-[#FFD22B]"
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border-2 border-[#14121B] poster-void-grid p-5 text-[#FAF7F0] shadow-[6px_6px_0px_#14EB9B] space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#FFD22B]">ICP_BLUEPRINT.json</span>
                <Badge variant="darkEmerald">
                  <Lock className="h-3 w-3" />
                  Locked State
                </Badge>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-[#363248] bg-[#12101A] p-4 font-mono text-xs leading-relaxed text-[#E7E3F3]">
                {JSON.stringify(
                  {
                    buyer_persona: answers.q1,
                    target_industry: answers.q2,
                    company_size: answers.q3,
                    pain_hook: answers.q4,
                    primary_cta: answers.q5,
                    is_icp_locked: true,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
