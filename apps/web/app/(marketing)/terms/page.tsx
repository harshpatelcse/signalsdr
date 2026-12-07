import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { LegalDocLayout, type LegalSection } from "@/components/marketing/legal-doc-layout";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms governing SignalSDR workspace usage, authorized subdomain sending, daily caps, bounce limits, and BYOK responsibility.",
};

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "eligibility",
    heading: "1. Workspace Eligibility & Authorized Domains",
    paragraphs: [
      "By creating a SignalSDR account, you confirm that you represent a legitimate business entity or authorized operator and that every sending email account or subdomain you connect is owned or explicitly authorized by your organization.",
    ],
    bullets: [
      "You are responsible for maintaining accurate DNS records (SPF, DKIM, DMARC) on connected domains.",
      "Impersonating third-party senders, spoofing From headers, or using compromised mailboxes is strictly prohibited.",
    ],
  },
  {
    id: "guardrails",
    heading: "2. Built-In Sending Caps & Bounce Protection",
    paragraphs: [
      "To maintain healthy mail ecosystems, SignalSDR enforces per-inbox daily sending limits (default 30/day, configurable within platform bounds), minimum inter-send jitter delays, and automatic inbox pausing if bounce rates exceed 5%.",
    ],
  },
  {
    id: "acceptable-use",
    heading: "3. Prohibited Conduct & Opt-Out Enforcement",
    paragraphs: [
      "You agree not to use SignalSDR for deceptive phishing, malware distribution, bulk consumer spam, or re-contacting individuals who have opted out via RFC 8058 one-click unsubscribe or STOP replies.",
    ],
    bullets: [
      "All campaigns must target relevant B2B recipients with honest subject lines and transparent sender identification.",
      "Attempting to circumvent the workspace Global Suppression List or auto-pause safety limits may result in workspace suspension.",
    ],
  },
  {
    id: "byok-third-party",
    heading: "4. BYOK Keys & Third-Party Providers",
    paragraphs: [
      "You remain responsible for complying with the terms of service and rate limits of any third-party LLM, enrichment, or SMTP/OAuth provider you link via BYOK or inbox connection (such as Google, Brevo, Resend, Zoho, Groq, or OpenRouter).",
    ],
  },
  {
    id: "availability",
    heading: "5. Service Tiers, Liability & Governing Principles",
    paragraphs: [
      "Free Starter, Growth, and Agency plans are provided subject to published campaign and inbox quotas. SignalSDR does not guarantee specific commercial reply rates or revenue outcomes and limits aggregate liability to fees paid in the preceding 12 months.",
    ],
  },
];

export default function TermsPage() {
  const guide = getGuideBySlug("terms")!;

  return (
    <MarketingPageShell showCta={false}>
      <PageHero
        eyebrow="Legal · Terms of Service"
        eyebrowVariant="amber"
        breadcrumbLabel="Terms of Service"
        title="Terms of Service &"
        highlight="Sender Standards"
        subtitle="Clear rules on domain authorization, daily sending guardrails, >5% bounce protection, BYOK keys, and responsible B2B outbound."
        primaryCta={{ label: "Create Free Workspace", href: "/signup" }}
        guideHref="/guides/terms"
        guideLabel="Read Terms & Usage Guide"
      />
      <LegalDocLayout
        eyebrow="LEGAL · TERMS"
        title="SignalSDR Terms of Service"
        lastUpdated="December 2026"
        summary="Built-in daily caps, mandatory DNS checks, and >5% bounce circuit breakers protect sender reputation across every workspace."
        sections={TERMS_SECTIONS}
        guideHref="/guides/terms"
        guideLabel="Open Terms & Usage Guide"
      />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
