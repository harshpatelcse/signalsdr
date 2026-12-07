import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { LegalDocLayout, type LegalSection } from "@/components/marketing/legal-doc-layout";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How SignalSDR handles workspace data, AES-256-GCM credential encryption, PostgreSQL Row-Level Security, and opt-out records.",
};

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "data-collected",
    heading: "1. Workspace & Account Data We Collect",
    paragraphs: [
      "When you create a SignalSDR workspace, we collect only the information required to provision your account and operate autonomous outbound workflows: your full name, work email address, bcrypt-hashed password, and workspace name.",
      "Inside your workspace, you control business context inputs (URLs, pitch summaries, PDF/DOCX uploads), locked ICP blueprints, CSV or discovered prospect contacts, campaign prompts, and reply synchronization logs.",
    ],
  },
  {
    id: "encryption-vault",
    heading: "2. AES-256-GCM Credential & BYOK Vault",
    paragraphs: [
      "All third-party credentials—including SMTP passwords, Google Gmail OAuth refresh tokens, and Bring-Your-Own-Key (BYOK) LLM or lead enrichment API keys—are encrypted at rest using authenticated AES-256-GCM encryption before storage.",
    ],
    bullets: [
      "Plaintext API keys and inbox passwords are never logged or returned in plaintext API responses.",
      "Settings endpoints display only masked key previews so workspace admins can confirm active configuration.",
      "You may overwrite or delete stored keys and connected inboxes at any time.",
    ],
  },
  {
    id: "tenant-isolation",
    heading: "3. Multi-Tenant PostgreSQL Row-Level Security",
    paragraphs: [
      "SignalSDR isolates every workspace at the database layer using PostgreSQL 16 Row-Level Security (RLS). Leads, uploaded CSVs, custom prompts, and reply threads belong strictly to your workspace.",
      "We never pool, resell, rent, or expose your uploaded prospect lists or campaign engagement data to other customers or third-party data brokers.",
    ],
  },
  {
    id: "subprocessors",
    heading: "4. LLM & Mail Relay Processing",
    paragraphs: [
      "When generating personalized outreach drafts or syncing replies, SignalSDR transmits only the prompt context necessary to your configured LLM provider (such as Gemini, Groq, OpenRouter, OpenAI, or Anthropic via BYOK) or connected mail transport (SMTP/Gmail API).",
    ],
  },
  {
    id: "retention-rights",
    heading: "5. Opt-Out Suppression & Deletion Rights",
    paragraphs: [
      "Prospect opt-outs recorded via one-click unsubscribe tokens (/unsubscribe/[token]) or STOP replies are preserved in your workspace Global Suppression List solely to guarantee suppressed recipients are never contacted again.",
      "Workspace owners may request complete workspace deletion or export/delete leads and suppression records directly inside the application or via support@signalsdr.io.",
    ],
  },
];

export default function PrivacyPage() {
  const guide = getGuideBySlug("privacy")!;

  return (
    <MarketingPageShell showCta={false}>
      <PageHero
        eyebrow="Legal · Privacy Policy"
        eyebrowVariant="violet"
        breadcrumbLabel="Privacy Policy"
        title="Privacy Policy &"
        highlight="Tenant Vault"
        subtitle="How SignalSDR protects workspace data using AES-256-GCM credential encryption, PostgreSQL Row-Level Security, and strict zero-resale isolation."
        primaryCta={{ label: "Inspect Vault in Settings", href: "/settings" }}
        guideHref="/guides/privacy"
        guideLabel="Read Privacy & Security Guide"
      />
      <LegalDocLayout
        eyebrow="LEGAL · PRIVACY"
        title="SignalSDR Privacy Policy"
        lastUpdated="December 2026"
        summary="Credentials and BYOK keys are encrypted with AES-256-GCM and every tenant dataset is enforced via PostgreSQL 16 RLS."
        sections={PRIVACY_SECTIONS}
        guideHref="/guides/privacy"
        guideLabel="Open Privacy Security Guide"
      />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
