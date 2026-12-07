"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ExternalLink, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GUIDES, getAccentClasses, type GuideCategory } from "@/lib/guides";

const CATEGORIES: Array<"All" | GuideCategory> = ["All", "Product", "Workspace", "Legal"];

export function GuidesHubClient() {
  const [category, setCategory] = useState<"All" | GuideCategory>("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDES.filter((g) => {
      const catMatch = category === "All" || g.category === category;
      const textMatch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.steps.some((s) => s.title.toLowerCase().includes(q));
      return catMatch && textMatch;
    });
  }, [category, query]);

  return (
    <section className="py-14 lg:py-20 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Filter Bar */}
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-5 sm:p-6 shadow-[6px_6px_0px_#14121B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              const count =
                cat === "All"
                  ? GUIDES.length
                  : GUIDES.filter((g) => g.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl border-2 border-[#14121B] px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                    active
                      ? "bg-[#14121B] text-[#FFD22B] shadow-[3px_3px_0px_#FF4D24]"
                      : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFF7D6]"
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#635F75]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search DNS, prompts, ICP, compliance..."
              aria-label="Search guides"
              className="pl-10"
            />
          </div>
        </div>

        {/* Guide Cards Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl border-2 border-[#14121B] bg-white p-12 text-center shadow-[6px_6px_0px_#14121B] space-y-3">
            <BookOpen className="mx-auto h-8 w-8 text-[#4B2BFF]" />
            <h2 className="font-display text-xl font-extrabold text-[#14121B]">
              No matching guides found
            </h2>
            <p className="text-sm text-[#4D4A5E]">
              Try clearing your search filter or switching back to All guides.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCategory("All");
                setQuery("");
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((guide) => {
              const accent = getAccentClasses(guide.accent);
              return (
                <article
                  key={guide.slug}
                  className={`group relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 flex flex-col justify-between gap-6 ${accent.shadow} transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5`}
                >
                  <div className={`absolute inset-x-0 top-0 h-2 ${accent.bar}`} />
                  <div className="space-y-4 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={accent.badge}>{guide.category}</Badge>
                      <span className="font-mono text-[11px] font-bold text-[#635F75]">
                        {guide.readTime} · {guide.steps.length} steps
                      </span>
                    </div>

                    <h2 className="font-display text-xl font-extrabold tracking-tight text-[#14121B]">
                      {guide.title}
                    </h2>

                    <p className="text-sm text-[#4D4A5E] leading-relaxed">
                      {guide.summary}
                    </p>
                  </div>

                  <div className="pt-4 border-t-2 border-[#14121B]/10 flex flex-wrap items-center justify-between gap-2">
                    <Button size="sm" asChild>
                      <Link href={`/guides/${guide.slug}`}>
                        Read Guide
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    <Link
                      href={guide.pageHref}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] underline underline-offset-2"
                    >
                      {guide.pageLabel}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
