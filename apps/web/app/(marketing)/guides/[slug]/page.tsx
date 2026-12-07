import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, ExternalLink } from "lucide-react";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { GuideDetailClient } from "@/components/marketing/guide-detail-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GUIDES, getAccentClasses, getGuideBySlug } from "@/lib/guides";

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) {
    return { title: "Guide Not Found" };
  }
  return {
    title: `${guide.title}`,
    description: guide.summary,
  };
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const idx = GUIDES.findIndex((g) => g.slug === slug);
  if (idx === -1) {
    notFound();
  }

  const guide = GUIDES[idx];
  const prevGuide = idx > 0 ? GUIDES[idx - 1] : null;
  const nextGuide = idx < GUIDES.length - 1 ? GUIDES[idx + 1] : null;
  const accent = getAccentClasses(guide.accent);

  return (
    <MarketingPageShell>
      {/* Guide Hero */}
      <section className="relative overflow-hidden py-12 lg:py-16 poster-grid-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="mb-6 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#4D4A5E]"
          >
            <Link href="/" className="hover:text-[#D8310E]">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[#635F75]" />
            <Link href="/guides" className="hover:text-[#D8310E]">
              Guides
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[#635F75]" />
            <span className="text-[#14121B]">{guide.shortTitle}</span>
          </nav>

          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={accent.badge}>{guide.category} Playbook</Badge>
              <span className="rounded-full border border-[#14121B]/25 bg-white px-3 py-0.5 font-mono text-xs font-bold text-[#4D4A5E]">
                {guide.readTime} · {guide.steps.length} steps
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.08] text-[#14121B]">
              {guide.title}
            </h1>

            <p className="mt-4 max-w-2xl text-base md:text-lg font-medium text-[#4D4A5E] leading-relaxed">
              {guide.summary}
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild>
                <Link href={guide.workspaceHref}>
                  {guide.workspaceLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={guide.pageHref}>
                  {guide.pageLabel}
                  <ExternalLink className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <GuideDetailClient guide={guide} prevGuide={prevGuide} nextGuide={nextGuide} />
    </MarketingPageShell>
  );
}
