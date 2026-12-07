import React from "react";
import Link from "next/link";
import { BookOpen, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export function LegalDocLayout({
  eyebrow,
  title,
  lastUpdated,
  summary,
  sections,
  guideHref,
  guideLabel,
}: {
  eyebrow: string;
  title: string;
  lastUpdated: string;
  summary: string;
  sections: LegalSection[];
  guideHref: string;
  guideLabel: string;
}) {
  return (
    <section className="py-14 lg:py-20 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sticky Sidebar TOC */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 shadow-[5px_5px_0px_#14121B] space-y-4">
            <Badge variant="cobalt">{eyebrow}</Badge>
            <h2 className="font-display text-lg font-extrabold text-[#14121B]">
              Sections in This Policy
            </h2>
            <ul className="space-y-2 text-sm">
              {sections.map((sec, idx) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 font-semibold text-[#4D4A5E] hover:bg-[#FFF7D6] hover:text-[#14121B] transition-colors"
                  >
                    <span className="font-mono text-xs font-extrabold text-[#4B2BFF]">
                      0{idx + 1}
                    </span>
                    <span className="truncate">{sec.heading}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="border-t-2 border-[#14121B]/10 pt-4 space-y-2">
              <p className="font-mono text-xs text-[#635F75]">Effective: {lastUpdated}</p>
              <Button variant="secondary" size="sm" className="w-full" asChild>
                <Link href={guideHref}>
                  <BookOpen className="h-3.5 w-3.5" />
                  {guideLabel}
                </Link>
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#14121B] bg-[#14121B] p-5 text-[#FAF7F0] shadow-[5px_5px_0px_#14EB9B] space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#14EB9B]">
              <ShieldCheck className="h-4 w-4" />
              Engineered Into Code
            </div>
            <p className="text-xs text-[#B8B3CC] leading-relaxed">
              {summary}
            </p>
          </div>
        </aside>

        {/* Main Policy Document */}
        <article className="lg:col-span-8 rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-10 shadow-[7px_7px_0px_#14121B] space-y-8">
          <header className="border-b-2 border-[#14121B]/10 pb-6 space-y-2">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#4B2BFF]">
              {eyebrow}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
              {title}
            </h1>
            <p className="text-xs font-semibold text-[#635F75]">Last updated: {lastUpdated}</p>
          </header>

          {sections.map((sec) => (
            <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-3">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#14121B]">
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p) => (
                <p key={p} className="text-sm sm:text-base text-[#4D4A5E] leading-relaxed">
                  {p}
                </p>
              ))}
              {sec.bullets && (
                <ul className="space-y-2 rounded-2xl border-2 border-[#14121B]/10 bg-[#FAF7F0] p-4 text-sm text-[#14121B]">
                  {sec.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#FF4D24]" />
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>
      </div>
    </section>
  );
}
