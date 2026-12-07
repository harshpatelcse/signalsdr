import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Ban,
  CheckCircle2,
  GitBranch,
  MailCheck,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { MarketingPageShell } from "@/components/marketing/page-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { GuideCallout } from "@/components/marketing/guide-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getGuideBySlug } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Deliverability & Domain Shield",
  description:
    "Subdomain isolation, automated SPF/DKIM/DMARC verification, human jitter, daily caps, sticky threading, and >5% bounce auto-pause.",
};

const SHIELD_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Mandatory DNS Verification",
    badge: "dnspython",
    desc: "Every inbox runs automated TXT checks for SPF (v=spf1), DKIM across 10+ common or custom selectors, and enforced DMARC (_dmarc) policies.",
    bar: "bg-[#14EB9B]",
    iconBg: "bg-[#14EB9B] text-[#14121B]",
  },
  {
    icon: GitBranch,
    title: "Sticky Sender Threading",
    badge: "In-Reply-To",
    desc: "Follow-ups always dispatch from the exact same subdomain inbox that sent Step 1, preserving Message-ID, In-Reply-To, and References headers.",
    bar: "bg-[#4B2BFF]",
    iconBg: "bg-[#4B2BFF] text-white",
  },
  {
    icon: Timer,
    title: "Daily Caps & Human Jitter",
    badge: "20–30/day",
    desc: "Configurable per-inbox daily limits (default 30/day) and minimum inter-send gaps (default 300s) eliminate suspicious robotic burst traffic.",
    bar: "bg-[#FFD22B]",
    iconBg: "bg-[#FFD22B] text-[#14121B]",
  },
  {
    icon: Ban,
    title: ">5% Bounce Auto-Pause",
    badge: "Circuit Breaker",
    desc: "If any connected inbox's bounce ratio crosses 5%, SignalSDR pauses that inbox automatically before sender reputation degrades.",
    bar: "bg-[#FF4D24]",
    iconBg: "bg-[#FF4D24] text-[#14121B]",
  },
];

const CLASSIFICATION_RULES = [
  {
    tag: "REPLY",
    badge: "emerald" as const,
    trigger: "Human reply matched via In-Reply-To / References",
    action: "Marks lead REPLIED, surfaces in Unified Reply Inbox, and cancels every QUEUED/DRAFT follow-up immediately.",
  },
  {
    tag: "OOO",
    badge: "amber" as const,
    trigger: "Auto-Submitted, X-Autoreply, or Out-of-Office text",
    action: "Logged cleanly for visibility without cancelling future follow-up steps for an active prospect.",
  },
  {
    tag: "UNSUBSCRIBE",
    badge: "rose" as const,
    trigger: "STOP, unsubscribe, remove me, or RFC 8058 one-click",
    action: "Updates lead to UNSUBSCRIBED, adds address to Global Suppression List, and halts all sequences.",
  },
  {
    tag: "BOUNCE",
    badge: "rose" as const,
    trigger: "Mailer-daemon, DSN, or 550 5.1.1 recipient rejection",
    action: "Flags lead bounced, increments inbox bounce telemetry, and triggers auto-pause if >5%.",
  },
];

export default function DeliverabilityPage() {
  const guide = getGuideBySlug("deliverability")!;

  return (
    <MarketingPageShell>
      <PageHero
        eyebrow="Product · Deliverability Shield"
        eyebrowVariant="emerald"
        breadcrumbLabel="Deliverability"
        title="Engineered to Land in"
        highlight="Primary Inbox"
        subtitle="Protect your primary brand domain. SignalSDR pairs subdomain isolation and live DNS authentication with sticky threading, bounce circuit breakers, and plain-text dispatch."
        primaryCta={{ label: "Open DNS Record Builder", href: "/dns-checker" }}
        guideHref="/guides/deliverability"
        guideLabel="Read Deliverability Playbook"
      />

      {/* Core Shield Pillars */}
      <section className="py-16 lg:py-24 poster-void-grid text-[#FAF7F0] border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <Badge variant="darkEmerald">
                <Activity className="h-3.5 w-3.5" />
                4-LAYER SENDER PROTECTION
              </Badge>
              <h2 className="mt-4 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-white">
                Built-In Guardrails on Every Outbound Queue
              </h2>
            </div>
            <Button variant="mint" asChild>
              <Link href="/inboxes">
                Check Connected Inboxes
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {SHIELD_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="relative overflow-hidden rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-6 space-y-4"
                >
                  <div className={`absolute inset-x-0 top-0 h-1.5 ${item.bar}`} />
                  <div className="flex items-center justify-between pt-1">
                    <div className={`inline-flex rounded-xl border-2 border-[#14121B] p-2.5 ${item.iconBg}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-lg border border-[#363248] bg-[#12101A] px-2 py-0.5 font-mono text-[11px] font-bold text-[#B8B3CC]">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-white">{item.title}</h3>
                  <p className="text-sm text-[#B8B3CC] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pre-Send Verification & Incoming IMAP Classification */}
      <section className="py-16 lg:py-24 poster-grid-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 rounded-3xl border-2 border-[#14121B] bg-[#FFF7D6] p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-5">
            <Badge variant="amber">PRE-SEND HYGIENE</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#14121B]">
              MX + Port-25 SMTP Verification Before Sending
            </h2>
            <p className="text-sm text-[#4D4A5E] leading-relaxed">
              Before any prospect enters an active sequence, SignalSDR verifies email syntax, filters disposable domains, resolves MX records, and probes SMTP RCPT with catch-all detection.
            </p>
            <ul className="space-y-3 text-sm text-[#14121B] font-medium">
              {[
                "Blocks throwaway domains (mailinator, yopmail, tempmail, etc.)",
                "Runs bogus-address probe to detect CATCH_ALL domains accurately",
                "Cross-checks workspace Global Suppression List prior to insert",
                "Dispatches plain-text emails with zero tracking pixels",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#055C42]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[6px_6px_0px_#14121B] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailCheck className="h-5 w-5 text-[#4B2BFF]" />
                <h2 className="font-display text-2xl font-extrabold text-[#14121B]">
                  Smart Incoming Reply Classification
                </h2>
              </div>
              <Badge variant="cobalt">IMAP &amp; Gmail API</Badge>
            </div>

            <div className="space-y-3">
              {CLASSIFICATION_RULES.map((rule) => (
                <div
                  key={rule.tag}
                  className="rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={rule.badge}>{rule.tag}</Badge>
                      <span className="text-xs font-bold text-[#14121B]">{rule.trigger}</span>
                    </div>
                    <p className="text-xs text-[#4D4A5E]">{rule.action}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <GuideCallout guide={guide} />
    </MarketingPageShell>
  );
}
