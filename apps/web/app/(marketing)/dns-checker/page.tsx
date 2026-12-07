import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { DnsCheckerBuilder } from "@/components/marketing/dns-checker-builder";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "DNS Checker — SPF, DKIM & DMARC Subdomain Guard",
  description:
    "Verify SPF, DKIM, and DMARC records on outbound subdomains and connect Brevo, Resend, Google OAuth, Zoho, or custom SMTP safely.",
};

export default function DnsCheckerPage() {
  const guide = getGuideBySlug("dns-checker")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Workspace · DNS Checker"
        eyebrowVariant="emerald"
        breadcrumbLabel="DNS Checker"
        title="Verify SPF, DKIM &amp; DMARC"
        highlight="Before Sending"
        subtitle="SignalSDR verifies your subdomain DNS posture automatically on inbox connect—supporting Brevo 300/day, Resend 100/day, 1-Click Gmail OAuth, Zoho, and Custom SMTP."
        primaryCta={{ label: "Open Live DNS Checker", href: "/inboxes" }}
        guideHref="/guides/dns-checker"
        guideLabel="Read DNS Setup Guide"
      />
      <DnsCheckerBuilder />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
