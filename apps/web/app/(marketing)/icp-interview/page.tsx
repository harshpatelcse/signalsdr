import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { IcpInterviewPreview } from "@/components/marketing/icp-interview-preview";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "ICP Interview — AI Context & Cross-Questioning",
  description:
    "Ingest your URL, pitch, or PDF/DOCX deck and answer 5 smart cross-questions to lock your Ideal Customer Profile before prospecting.",
};

export default function IcpInterviewPage() {
  const guide = getGuideBySlug("icp-interview")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Workspace · ICP Interview"
        eyebrowVariant="amber"
        breadcrumbLabel="ICP Interview"
        title="Lock Your Exact ICP in"
        highlight="5 Smart Questions"
        subtitle="Drop your website URL, raw pitch, or sales deck. SignalSDR interviews you on buyers, triggers, and CTA—locking a clean ICP_BLUEPRINT.json before discovery begins."
        primaryCta={{ label: "Open Live ICP Interview", href: "/onboarding" }}
        guideHref="/guides/icp-interview"
        guideLabel="Read ICP Interview Guide"
      />
      <IcpInterviewPreview />
      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
