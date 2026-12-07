import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { LegalDocLayout, type LegalSection } from "@/components/marketing/legal-doc-layout";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Anti-Spam & Compliance Policy",
  description:
    "SignalSDR's mandatory RFC 8058 one-click unsubscribe, STOP reply suppression, Global Suppression List, and CAN-SPAM / GDPR / India DPDP 2023 safeguards.",
};

const ANTISPAM_SECTIONS: LegalSection[] = [
  {
    id: "zero-tolerance",
    heading: "1. Zero Tolerance for Deceptive or Unsolicited Bulk Spam",
    paragraphs: [
      "SignalSDR is engineered strictly for targeted, relevant B2B outreach—not unverified mass email blasts. Deceptive subject lines, forged headers, scraped consumer email lists, or hidden opt-outs are strictly prohibited.",
    ],
  },
  {
    id: "rfc8058",
    heading: "2. Mandatory RFC 8058 One-Click Unsubscribe & Plain-Text Opt-Out",
    paragraphs: [
      "Every outbound message sent through SignalSDR carries cryptographically signed List-Unsubscribe and List-Unsubscribe-Post headers alongside an accessible opt-out link.",
    ],
    bullets: [
      "Clicking or POSTing to /unsubscribe/[token] runs an atomic transaction adding the recipient to suppression_list, updating sequence_status to UNSUBSCRIBED, and cancelling every QUEUED and DRAFT follow-up.",
      "SignalSDR's IMAP and Gmail API reply classifiers automatically recognize 'stop', 'unsubscribe', 'remove me', and opt-out phrases and trigger the same suppression immediately.",
    ],
  },
  {
    id: "global-suppression",
    heading: "3. Workspace-Wide Global Suppression List",
    paragraphs: [
      "Every workspace maintains a persistent Global Suppression List in /settings supporting both exact email addresses and full domains (e.g. competitor.io). Both auto-discovery and CSV lead imports filter against suppressed entries automatically.",
    ],
  },
  {
    id: "frameworks",
    heading: "4. Regional Compliance: CAN-SPAM, GDPR & India DPDP 2023",
    paragraphs: [
      "Our architecture embeds technical controls supporting compliance with major global messaging and privacy standards when operated responsibly by the sender:",
    ],
    bullets: [
      "US CAN-SPAM Act: Accurate From/Reply-To headers, truthful non-deceptive subjects, valid business identity, and immediate opt-out honoring.",
      "EU / UK GDPR: Supports B2B legitimate-interest relevance via locked ICP filtering, data minimization, and instant erasure/suppression.",
      "India DPDP Act 2023: Clear purpose limitation, encrypted credential storage, and streamlined consent withdrawal via one-click opt-out.",
    ],
  },
];

export default function AntiSpamPage() {
  const guide = getGuideBySlug("anti-spam")!;

  return (
    <MarketingPageShell showCta={false}>
      <PageHero
        eyebrow="Legal · Anti-Spam & Compliance"
        eyebrowVariant="vermilion"
        breadcrumbLabel="Anti-Spam Policy"
        title="Anti-Spam &"
        highlight="Compliance Policy"
        subtitle="CAN-SPAM, GDPR, India DPDP 2023, and RFC 8058 one-click opt-out enforcement built directly into our outbound dispatch and IMAP sync engine."
        primaryCta={{ label: "Open Suppression List", href: "/settings" }}
        guideHref="/guides/anti-spam"
        guideLabel="Read Compliance Playbook"
      />
      <LegalDocLayout
        eyebrow="LEGAL · ANTI-SPAM"
        title="SignalSDR Anti-Spam & Compliance Policy"
        lastUpdated="December 2026"
        summary="Every outbound message enforces RFC 8058 one-click unsubscribe headers, automatic STOP classification, and workspace-wide Global Suppression."
        sections={ANTISPAM_SECTIONS}
        guideHref="/guides/anti-spam"
        guideLabel="Open Compliance Checklist Guide"
      />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
