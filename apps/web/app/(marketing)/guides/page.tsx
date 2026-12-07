import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { GuidesHubClient } from "@/components/marketing/guides-hub-client";

export const metadata: Metadata = {
  title: "Guides & Playbooks",
  description:
    "Complete step-by-step guides for every SignalSDR module—pipeline setup, Prompt Studio, deliverability, pricing/BYOK, ICP interview, DNS checker, and compliance.",
};

export default function GuidesHubPage() {
  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Playbooks & Docs · 11 Guides"
        eyebrowVariant="amber"
        breadcrumbLabel="Guides"
        title="SignalSDR Setup &"
        highlight="Operator Guides"
        subtitle="Every product module, workspace tool, and compliance standard documented step-by-step with copyable prompt templates, DNS records, checklists, and troubleshooting."
        primaryCta={{ label: "Start Free Workspace", href: "/signup" }}
      />
      <GuidesHubClient />
    </MarketingPageShell>
  );
}
