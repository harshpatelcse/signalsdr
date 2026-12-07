import type { Metadata } from "next";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { SignalRadarTool } from "@/components/marketing/signal-radar-tool";

export const metadata: Metadata = {
  title: "Free B2B Signal Radar & AEO Audit",
  description:
    "Discover live Greenhouse/Ashby/Lever open roles, RDAP domain age, crt.sh subdomains, 40+ tech stack signatures, and AEO readiness with citations.",
};

export default function SignalRadarPage() {
  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Free GTM Tool · Live Signals"
        eyebrowVariant="vermilion"
        breadcrumbLabel="Signal Radar"
        title="Uncover Live Buying Signals"
        highlight="With Exact Citations"
        subtitle="Probe zero-key ATS job boards, RDAP domain age, certificate transparency subdomains, tech stack signatures, and AEO readiness before writing Step 1."
        primaryCta={{ label: "Run Full Autopilot Free", href: "/signup" }}
      />
      <SignalRadarTool />
    </MarketingPageShell>
  );
}
