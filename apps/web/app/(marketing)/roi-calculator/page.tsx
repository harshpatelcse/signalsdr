import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { RoiCalculatorTool } from "@/components/marketing/roi-calculator-tool";

export const metadata: Metadata = {
  title: "Free Outbound Subdomain & ROI Capacity Calculator",
  description:
    "Calculate exactly how many backup subdomains, sender inboxes, and daily emails you need to hit your monthly meeting goal safely.",
};

export default function RoiCalculatorPage() {
  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Free GTM Tool · Capacity Math"
        eyebrowVariant="amber"
        breadcrumbLabel="ROI Calculator"
        title="Plan Safe Subdomain"
        highlight="Outbound Volume"
        subtitle="Protect sender reputation by sizing backup domains and rotating inboxes at 20–30 cold emails/day per mailbox."
        primaryCta={{ label: "Connect Subdomains Free", href: "/signup" }}
      />
      <RoiCalculatorTool />
    </MarketingPageShell>
  );
}
