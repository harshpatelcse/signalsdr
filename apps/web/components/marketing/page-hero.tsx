import React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function PageHero({
  eyebrow,
  eyebrowVariant = "amber",
  breadcrumbLabel,
  title,
  highlight,
  subtitle,
  primaryCta,
  guideHref,
  guideLabel = "Read Step-by-Step Guide",
}: {
  eyebrow: string;
  eyebrowVariant?: BadgeProps["variant"];
  breadcrumbLabel: string;
  title: string;
  highlight?: string;
  subtitle: string;
  primaryCta?: { label: string; href: string };
  guideHref?: string;
  guideLabel?: string;
}) {
  return (
    <section className="relative overflow-hidden py-14 lg:py-20 poster-grid-bg border-b-2 border-[#14121B]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#FF4D24]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 -right-24 h-80 w-80 rounded-full bg-[#FFD22B]/22 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#4D4A5E]"
        >
          <Link href="/" className="hover:text-[#D8310E] transition-colors">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-[#635F75]" />
          <span className="text-[#14121B]">{breadcrumbLabel}</span>
        </nav>

        <div className="max-w-4xl">
          <Badge variant={eyebrowVariant} className="px-3.5 py-1 text-xs uppercase tracking-wider shadow-[2px_2px_0px_#14121B]">
            {eyebrow}
          </Badge>

          <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.035em] leading-[1.05] text-[#14121B]">
            {title}{" "}
            {highlight && (
              <span className="inline-block rounded-xl border-2 border-[#14121B] bg-[#FFD22B] px-2.5 py-0.5 shadow-[4px_4px_0px_#14121B]">
                {highlight}
              </span>
            )}
          </h1>

          <p className="mt-5 max-w-2xl text-base md:text-lg font-medium leading-relaxed text-[#4D4A5E]">
            {subtitle}
          </p>

          {(primaryCta || guideHref) && (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {primaryCta && (
                <Button size="lg" asChild>
                  <Link href={primaryCta.href}>
                    {primaryCta.label}
                    <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                  </Link>
                </Button>
              )}
              {guideHref && (
                <Button size="lg" variant="outline" asChild>
                  <Link href={guideHref}>
                    <BookOpen className="h-4 w-4 text-[#4B2BFF]" strokeWidth={2.2} />
                    {guideLabel}
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
