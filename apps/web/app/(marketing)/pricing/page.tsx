import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { PricingInteractive } from "@/components/marketing/pricing-interactive";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Pricing — Start Free, Scale with BYOK",
  description:
    "Start at $0/mo on Free Starter with 2 subdomain inboxes, AI ICP interview, and encrypted BYOK LLM keys with zero markup.",
};

export default function PricingPage() {
  const guide = getGuideBySlug("pricing")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Product · Pricing"
        eyebrowVariant="amber"
        breadcrumbLabel="Pricing"
        title="Start at $0. Scale When"
        highlight="Pipeline Prints"
        subtitle="Built on an open-source, maximum-free stack. Bring your own subdomain inboxes and optional BYOK keys for unlimited outbound at zero platform markup."
        primaryCta={{ label: "Start Free Starter ($0/mo)", href: "/signup?plan=free" }}
        guideHref="/guides/pricing"
        guideLabel="Read Pricing & BYOK Guide"
      />
      <PricingInteractive />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
