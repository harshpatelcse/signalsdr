import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { PermutatorTool } from "@/components/marketing/permutator-tool";

export const metadata: Metadata = {
  title: "Free Corporate Email Permutator & MX Confidence Checker",
  description:
    "Generate ranked corporate email permutations and run live DNS MX fingerprinting plus Port-443 Gravatar, OpenPGP, and GitHub checks.",
};

export default function PermutatorPage() {
  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Free GTM Tool · Email Finder"
        eyebrowVariant="emerald"
        breadcrumbLabel="Email Permutator"
        title="Find & Score Corporate"
        highlight="Email Patterns Free"
        subtitle="Generate ranked B2B email patterns, identify Google Workspace / Microsoft 365 / Mimecast gateways, and check public identity proofs without Port 25."
        primaryCta={{ label: "Auto-Discover Leads Free", href: "/signup" }}
      />
      <PermutatorTool />
    </MarketingPageShell>
  );
}
