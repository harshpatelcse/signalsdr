import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { EmailGraderTool } from "@/components/marketing/email-grader-tool";

export const metadata: Metadata = {
  title: "Free Cold Email & Anti-Slop Grader",
  description:
    "Test your cold email for readability, AI-slop clichés, spam trigger words, link density, and mobile subject line cutoff before hitting send.",
};

export default function EmailGraderPage() {
  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Free GTM Tool · Copy QA"
        eyebrowVariant="cobalt"
        breadcrumbLabel="Email Grader"
        title="Grade Cold Emails Against"
        highlight="AI Slop & Spam"
        subtitle="Audit Flesch readability, mobile subject truncation, spam trigger words, AI cliché phrasing, and unrendered variables in milliseconds."
        primaryCta={{ label: "Try Prompt Studio Free", href: "/signup" }}
      />
      <EmailGraderTool />
    </MarketingPageShell>
  );
}
