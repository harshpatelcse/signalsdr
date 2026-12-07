import React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAccentClasses, type GuideItem } from "@/lib/guides";

export function GuideCallout({ guide }: { guide: GuideItem }) {
  const accent = getAccentClasses(guide.accent);

  return (
    <section className="py-14 lg:py-16 poster-cream-bg border-t-2 border-[#14121B]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className={`relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-10 ${accent.shadow}`}
        >
          <div className={`absolute inset-x-0 top-0 h-2 ${accent.bar}`} />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-1">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={accent.badge}>
                  <BookOpen className="h-3 w-3" />
                  Step-by-Step Companion Guide
                </Badge>
                <span className="font-mono text-xs font-bold text-[#4D4A5E]">
                  {guide.readTime} · {guide.steps.length} actionable steps
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14121B]">
                {guide.title}
              </h2>
              <p className="text-sm sm:text-base text-[#4D4A5E] leading-relaxed">
                {guide.summary}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button asChild>
                  <Link href={`/guides/${guide.slug}`}>
                    Open Full Guide
                    <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href={guide.workspaceHref}>{guide.workspaceLabel}</Link>
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-5 space-y-3">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#14121B]">
                Inside This Playbook
              </p>
              <ul className="space-y-2.5">
                {guide.steps.map((s) => (
                  <li key={s.num} className="flex items-start gap-2.5 text-xs sm:text-sm">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#14121B] bg-[#FFD22B] font-mono text-[10px] font-extrabold text-[#14121B]">
                      {s.num}
                    </span>
                    <span className="font-semibold text-[#14121B]">{s.title}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-[#14121B]/15 flex items-center gap-2 text-xs font-bold text-[#055C42]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Includes copyable templates, checklist &amp; troubleshooting
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
