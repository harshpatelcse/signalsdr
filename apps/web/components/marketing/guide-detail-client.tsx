"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopySnippet } from "@/components/marketing/copy-snippet";
import { getAccentClasses, type GuideItem } from "@/lib/guides";

export function GuideDetailClient({
  guide,
  prevGuide,
  nextGuide,
}: {
  guide: GuideItem;
  prevGuide: GuideItem | null;
  nextGuide: GuideItem | null;
}) {
  const accent = getAccentClasses(guide.accent);
  const totalChecklistItems = guide.steps.reduce(
    (sum, s) => sum + s.checklist.length,
    0
  );
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});

  function toggleItem(key: string) {
    setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const completedCount = Object.values(checkedMap).filter(Boolean).length;

  return (
    <section className="py-12 lg:py-16 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sticky Left Guide Sidebar */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
            <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 shadow-[5px_5px_0px_#14121B] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Badge variant={accent.badge}>{guide.category} Guide</Badge>
                <span className="font-mono text-xs font-bold text-[#055C42]">
                  {completedCount}/{totalChecklistItems} checked
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full border border-[#14121B] bg-[#FAF7F0] overflow-hidden">
                <div
                  className="h-full bg-[#14EB9B] transition-all duration-200"
                  style={{
                    width:
                      totalChecklistItems > 0
                        ? `${Math.round((completedCount / totalChecklistItems) * 100)}%`
                        : "0%",
                  }}
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#635F75]">
                  Steps in This Guide
                </p>
                {guide.steps.map((step) => (
                  <a
                    key={step.num}
                    href={`#step-${step.num}`}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold text-[#14121B] hover:bg-[#FFF7D6] transition-colors"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#14121B] bg-[#FFD22B] font-mono text-[10px]">
                      {step.num}
                    </span>
                    <span className="truncate">{step.title}</span>
                  </a>
                ))}
              </div>

              <div className="border-t-2 border-[#14121B]/10 pt-4 space-y-2.5">
                <Button className="w-full" size="sm" asChild>
                  <Link href={guide.workspaceHref}>
                    {guide.workspaceLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                <Button variant="outline" className="w-full" size="sm" asChild>
                  <Link href={guide.pageHref}>
                    {guide.pageLabel}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>

            {/* Prerequisites Box */}
            <div className="rounded-3xl border-2 border-[#14121B] bg-[#FFF7D6] p-5 shadow-[5px_5px_0px_#14121B] space-y-3">
              <p className="font-display text-sm font-extrabold text-[#14121B]">
                Prerequisites
              </p>
              <ul className="space-y-2 text-xs text-[#4D4A5E]">
                {guide.prerequisites.map((req) => (
                  <li key={req} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#055C42]" />
                    <span className="font-medium text-[#14121B]">{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Main Guide Content */}
          <div className="lg:col-span-8 space-y-8">
            {/* Step-by-Step Cards */}
            {guide.steps.map((step) => (
              <section
                key={step.num}
                id={`step-${step.num}`}
                className="scroll-mt-24 relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-5"
              >
                <div className={`absolute inset-x-0 top-0 h-1.5 ${accent.bar}`} />

                <div className="flex items-start gap-3.5 pt-1">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#14121B] font-mono text-sm font-extrabold ${accent.bgSolid} ${accent.textOnSolid}`}
                  >
                    {step.num}
                  </span>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#14121B]">
                      {step.title}
                    </h2>
                    <p className="mt-1.5 text-sm sm:text-base text-[#4D4A5E] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </div>

                {/* Interactive Checklist */}
                <div className="space-y-2.5">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#635F75]">
                    Action Checklist (Click to Track Progress)
                  </p>
                  <div className="space-y-2">
                    {step.checklist.map((item, idx) => {
                      const key = `${step.num}-${idx}`;
                      const checked = Boolean(checkedMap[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleItem(key)}
                          className={`w-full text-left flex items-start gap-3 rounded-2xl border-2 p-3.5 text-sm transition-all cursor-pointer ${
                            checked
                              ? "border-[#055C42] bg-[#E2FCEF]"
                              : "border-[#14121B]/15 bg-[#FAF7F0] hover:border-[#14121B]"
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#14121B] ${
                              checked ? "bg-[#14EB9B] text-[#14121B]" : "bg-white"
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                          </span>
                          <span
                            className={`leading-relaxed ${
                              checked
                                ? "font-semibold text-[#055C42] line-through"
                                : "font-medium text-[#14121B]"
                            }`}
                          >
                            {item}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {step.codeBlock && (
                  <CopySnippet
                    label={step.codeBlock.label}
                    language={step.codeBlock.language}
                    content={step.codeBlock.content}
                  />
                )}

                {step.tip && (
                  <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-4 flex items-start gap-3 text-xs sm:text-sm">
                    <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-[#D8310E]" />
                    <p className="font-medium text-[#14121B]">
                      <strong className="font-extrabold">Pro Tip:</strong> {step.tip}
                    </p>
                  </div>
                )}
              </section>
            ))}

            {/* Best Practices */}
            <section className="rounded-3xl border-2 border-[#14121B] bg-[#EDE9FF] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-5">
              <div className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-[#4B2BFF]" />
                <h2 className="font-display text-2xl font-extrabold text-[#14121B]">
                  Operator Best Practices
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {guide.bestPractices.map((bp) => (
                  <div
                    key={bp.title}
                    className="rounded-2xl border-2 border-[#14121B] bg-white p-5 space-y-1.5"
                  >
                    <h3 className="font-display text-base font-extrabold text-[#14121B]">
                      {bp.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#4D4A5E] leading-relaxed">
                      {bp.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Troubleshooting */}
            <section className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-[#D8310E]" />
                <h2 className="font-display text-2xl font-extrabold text-[#14121B]">
                  Troubleshooting Common Issues
                </h2>
              </div>
              <div className="space-y-3">
                {guide.troubleshooting.map((tr) => (
                  <div
                    key={tr.issue}
                    className="rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-4 space-y-1.5"
                  >
                    <p className="text-sm font-extrabold text-[#D8310E]">{tr.issue}</p>
                    <p className="text-xs sm:text-sm text-[#14121B] font-medium leading-relaxed">
                      {tr.fix}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Guide FAQs */}
            {guide.faqs.length > 0 && (
              <section className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-4">
                <h2 className="font-display text-2xl font-extrabold text-[#14121B]">
                  Quick Answers
                </h2>
                <div className="divide-y-2 divide-[#14121B]/10">
                  {guide.faqs.map((faq) => (
                    <div key={faq.q} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-[#14121B]">{faq.q}</h3>
                      <p className="text-xs sm:text-sm text-[#4D4A5E] leading-relaxed">{faq.a}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Prev / Next Guide Footer Navigation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {prevGuide ? (
                <Link
                  href={`/guides/${prevGuide.slug}`}
                  className="rounded-2xl border-2 border-[#14121B] bg-white p-5 shadow-[4px_4px_0px_#14121B] hover:bg-[#FFF7D6] transition-all"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#635F75]">
                    <ArrowLeft className="h-3 w-3" />
                    Previous Guide
                  </span>
                  <p className="mt-1 font-display text-base font-extrabold text-[#14121B]">
                    {prevGuide.shortTitle}
                  </p>
                </Link>
              ) : (
                <div />
              )}

              {nextGuide && (
                <Link
                  href={`/guides/${nextGuide.slug}`}
                  className="rounded-2xl border-2 border-[#14121B] bg-white p-5 text-right shadow-[4px_4px_0px_#14121B] hover:bg-[#FFF7D6] transition-all"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#635F75]">
                    Next Guide
                    <ArrowRight className="h-3 w-3" />
                  </span>
                  <p className="mt-1 font-display text-base font-extrabold text-[#14121B]">
                    {nextGuide.shortTitle}
                  </p>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
