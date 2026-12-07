import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { PromptStudioPlayground } from "@/components/marketing/prompt-studio-playground";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Custom AI Prompt Studio",
  description:
    "Control system instructions, dynamic prospect variables, and multi-step follow-up angles inside SignalSDR's Custom AI Prompt Studio.",
};

export default function PromptStudioPage() {
  const guide = getGuideBySlug("prompt-studio")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Product · Prompt Studio"
        eyebrowVariant="violet"
        breadcrumbLabel="Prompt Studio"
        title="Custom AI Prompt Studio for"
        highlight="Human-Grade Copy"
        subtitle="Zero generic mail-merge slop. Combine strict System Prompt guardrails, live website micro-enrichment, and dynamic variables to generate crisp plain-text cold emails."
        primaryCta={{ label: "Open Campaign Studio", href: "/campaigns" }}
        guideHref="/guides/prompt-studio"
        guideLabel="Read Prompt Engineering Guide"
      />
      <PromptStudioPlayground />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
