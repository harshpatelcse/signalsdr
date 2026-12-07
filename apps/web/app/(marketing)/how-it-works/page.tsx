import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { HowItWorksInteractive } from "@/components/marketing/how-it-works-interactive";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "How It Works — Autonomous B2B Pipeline",
  description:
    "See how SignalSDR transforms a website URL or pitch into a locked ICP, verified leads, personalized cold emails, and reply-halting sequences.",
};

export default function HowItWorksPage() {
  const guide = getGuideBySlug("how-it-works")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Product · How It Works"
        eyebrowVariant="vermilion"
        breadcrumbLabel="How It Works"
        title="From Website URL to"
        highlight="Booked Replies"
        subtitle="One cohesive autonomous pipeline replaces fragmented scrapers, verifiers, AI writers, and sequencers—with deliverability guardrails built into every step."
        primaryCta={{ label: "Start Free Pipeline", href: "/signup" }}
        guideHref="/guides/how-it-works"
        guideLabel="Read Step-by-Step Guide"
      />
      <HowItWorksInteractive />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
