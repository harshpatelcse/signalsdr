"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Ban,
  Check,
  GitBranch,
  Globe,
  ShieldAlert,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { HeroPipelineShowcase } from "@/components/marketing/hero-pipeline-showcase";
import { BentoFeaturesSection } from "@/components/marketing/bento-features";
import { FaqAndFooter } from "@/components/marketing/faq-and-footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthToken } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";

const HOW_IT_WORKS_STEPS = [
  {
    num: "01",
    title: "Drop Your Business Context",
    desc: "Paste text, enter a URL, or upload a PDF/DOCX deck.",
  },
  {
    num: "02",
    title: "Answer 5 Smart Cross-Questions",
    desc: "AI interviews you to lock down exact ICP, buyer pain points, proof points, and CTA.",
  },
  {
    num: "03",
    title: "Auto-Discover & Verify Leads",
    desc: "Converts ICP into prospect lists (or CSV upload) with built-in MX & SMTP verification.",
  },
  {
    num: "04",
    title: "Hyper-Personalize With Custom Prompts",
    desc: "Unique plain-text cold emails per prospect using editable AI prompts.",
  },
  {
    num: "05",
    title: "Send Safely Across Subdomains",
    desc: "Connect multiple subdomain inboxes with round-robin rotation, daily caps, jitter, and SPF/DKIM/DMARC checks.",
  },
  {
    num: "06",
    title: "Interval Follow-Ups That Stop on Reply",
    desc: "Threaded follow-ups run automatically and halt the moment a prospect replies.",
  },
];

const DELIVERABILITY_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Mandatory DNS Checks",
    desc: "Instant SPF, DKIM, and DMARC verification before sending a single email.",
  },
  {
    icon: GitBranch,
    title: "Sticky Sender Threading",
    desc: "Follow-ups always send from the exact same subdomain inbox with In-Reply-To headers.",
  },
  {
    icon: Timer,
    title: "Human-Like Jitter & Daily Caps",
    desc: "Randomized inter-send delays plus strict per-inbox caps protect sender reputation.",
  },
  {
    icon: Ban,
    title: "Auto-Pause & Global Suppression",
    desc: "Auto-pause on >5% bounce spikes plus one-click unsubscribe and Reply STOP suppression.",
  },
];

const PRICING_TIERS = [
  {
    name: "Free Starter",
    price: "$0",
    period: "/mo",
    desc: "Everything you need to validate your outbound ICP at $0 burn.",
    popular: false,
    cta: "Start Free",
    href: "/signup?plan=free",
    features: [
      "1 active campaign",
      "2 connected subdomain inboxes",
      "AI ICP cross-questioning & lock",
      "50 verified leads/mo (unlimited via CSV/BYOK)",
      "Custom prompts & automated follow-ups",
    ],
  },
  {
    name: "Growth",
    price: "$39",
    period: "/mo",
    desc: "Built for founders & lean sales teams scaling daily outbound.",
    popular: true,
    cta: "Start Free / Upgrade",
    href: "/signup?plan=growth",
    features: [
      "Unlimited active campaigns",
      "Up to 15 subdomain inboxes",
      "1,000+ enriched leads/mo",
      "A/B subject line testing",
      "Priority AI waterfall routing & webhooks",
    ],
  },
  {
    name: "Agency",
    price: "$129",
    period: "/mo",
    desc: "Multi-client workspaces and unlimited subdomain capacity.",
    popular: false,
    cta: "Early Access",
    href: "/signup?plan=agency",
    features: [
      "Multi-client isolated workspaces",
      "Unlimited subdomain inboxes",
      "White-label campaign reports",
      "Higher enrichment & batch quotas",
      "Dedicated queue priority",
    ],
  },
];

export function LandingClient() {
  const router = useRouter();
  const [heroUrl, setHeroUrl] = useState("");
  const [urlError, setUrlError] = useState("");

  function handleHeroSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = heroUrl.trim();
    if (!trimmed) {
      setUrlError("Enter your website URL (e.g. https://yourcompany.com)");
      return;
    }
    setUrlError("");
    trackEvent("hero_url_submitted", { url: trimmed });
    const targetParam = encodeURIComponent(trimmed);
    const token = getAuthToken();
    router.push(token ? `/onboarding?url=${targetParam}` : `/signup?url=${targetParam}`);
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNavbar />

      {/* Section 2: Hero Section */}
      <section className="pt-16 pb-20 lg:pt-20 lg:pb-28 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-blue-600">
            ALL-IN-ONE AUTONOMOUS AI SDR
          </div>

          <h1 className="mx-auto mt-6 max-w-4xl font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-[-0.03em] leading-[1.08] text-slate-900">
            Turn Your Website URL Into Booked B2B Replies — On Autopilot.
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base md:text-lg text-slate-600 leading-relaxed">
            Share your website, a doc, or a quick pitch. Our AI asks targeted cross-questions to lock your exact ICP, finds verified leads, writes hyper-personalized cold emails, and sends automated follow-ups across multiple subdomain inboxes—stopping the moment a lead replies.
          </p>

          <form
            onSubmit={handleHeroSubmit}
            className="mx-auto mt-8 flex max-w-xl flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2 shadow-sm focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20"
          >
            <div className="flex flex-1 items-center gap-2.5 px-2.5">
              <Globe className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.5} />
              <input
                type="text"
                value={heroUrl}
                onChange={(e) => {
                  setHeroUrl(e.target.value);
                  if (urlError) setUrlError("");
                }}
                placeholder="Enter your website URL (e.g. acmecloud.io)"
                aria-label="Enter your website URL"
                className="h-10 w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" className="shrink-0">
              Build My ICP Free
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          </form>
          {urlError && (
            <p className="mt-2 text-xs font-medium text-red-600">{urlError}</p>
          )}

          <p className="mt-4 text-xs sm:text-sm text-slate-500">
            Free tier included &middot; Bring your own subdomain inboxes &middot; Setup in &lt; 10 mins
          </p>

          <HeroPipelineShowcase />
        </div>
      </section>

      {/* Section 3: Problem vs. Solution */}
      <section className="py-24 lg:py-32 bg-slate-50 border-y border-slate-200/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              Replace Your Duct-Taped Outbound Stack
            </h2>
            <p className="mt-3 text-base md:text-lg text-slate-600">
              Stop paying four separate subscriptions to juggle CSV exports and generic merge-tag templates.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Old Fragmented Stack */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between">
                <Badge variant="rose">Old Fragmented Stack</Badge>
                <span className="font-mono text-sm font-semibold text-red-600">$285–$500+/mo</span>
              </div>
              <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                4 Disconnected Tools &amp; Burned Domains
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-600">
                {[
                  "Lead Database ($99/mo) + Email Verifier ($49/mo)",
                  "AI Copywriter ($40/mo) + Multi-Inbox Sequencer ($97/mo)",
                  "Endless CSV exports, formatting errors, and stale contacts",
                  "Generic Hi {{FirstName}} templates with sub-1% reply rates",
                  "Risk of blasting from primary company domains without DNS checks",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500" strokeWidth={1.75} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Unified AI SDR */}
            <div className="rounded-2xl border-2 border-blue-600 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between">
                <Badge variant="cobalt">Unified AI SDR</Badge>
                <span className="font-mono text-sm font-semibold text-emerald-600">Starts at $0/mo</span>
              </div>
              <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                One Autonomous Pipeline from URL to Reply
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-700">
                {[
                  "Business Context Ingestion -> 5 Targeted AI Cross-Questions",
                  "Locked ICP Blueprint -> Hybrid Verified Leads (MX + SMTP)",
                  "Custom Prompt Studio with per-prospect micro-enrichment",
                  "Round-robin Subdomain Rotation + SPF/DKIM/DMARC guardrails",
                  "Cursor-based IMAP sync that stops follow-ups the second they reply",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" strokeWidth={2} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: How It Works (6-Step Autonomous Pipeline) */}
      <section id="how-it-works" className="py-24 lg:py-32 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-600">
              HOW IT WORKS
            </div>
            <h2 className="mt-4 font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              Six Steps From Website URL to Qualified Conversations
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-colors hover:border-blue-200"
              >
                <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-600">
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Deep-Dive Feature Bento Grid */}
      <BentoFeaturesSection />

      {/* Section 6: Deliverability & Domain Protection Band (Dark Obsidian #09090B) */}
      <section id="deliverability" className="py-24 lg:py-32 bg-[#09090B] text-white border-y border-zinc-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="darkEmerald">
              <Activity className="h-3.5 w-3.5" strokeWidth={1.5} />
              Deliverability Shield
            </Badge>
            <h2 className="mt-4 font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              Built to Land in Primary, Not Spam.
            </h2>
            <p className="mt-3 text-base md:text-lg text-zinc-400">
              Sender reputation is engineered into every queue, lock, and DNS check by default.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DELIVERABILITY_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-[#27272A] bg-[#18181B] p-6 space-y-4"
                >
                  <div className="inline-flex rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-emerald-400">
                    <Icon className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 7: Transparent Free-First Pricing */}
      <section id="pricing" className="py-24 lg:py-32 bg-slate-50 border-b border-slate-200/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              Start at $0. Scale When Pipeline Prints.
            </h2>
            <p className="mt-3 text-base md:text-lg text-slate-600">
              Bring your own subdomain inboxes and optional BYOK keys for unlimited volume with zero platform markup.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-2xl bg-white p-6 sm:p-8 flex flex-col justify-between ${
                  tier.popular
                    ? "border-2 border-blue-600 shadow-lg shadow-blue-600/5"
                    : "border border-slate-200 shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-semibold text-slate-900">
                      {tier.name}
                    </h3>
                    {tier.popular && <Badge variant="cobalt">Most Popular</Badge>}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold tracking-tight text-slate-900">
                      {tier.price}
                    </span>
                    <span className="text-sm text-slate-500">{tier.period}</span>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">{tier.desc}</p>

                  <ul className="mt-6 space-y-3 border-t border-slate-100 pt-6 text-sm text-slate-700">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" strokeWidth={2} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Button
                    variant={tier.popular ? "default" : "outline"}
                    className="w-full"
                    size="lg"
                    asChild
                    onClick={() => trackEvent("pricing_tier_clicked", { tier: tier.name })}
                  >
                    <Link href={tier.href}>{tier.cta}</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sections 8 & 9: FAQ + Final CTA + Footer */}
      <FaqAndFooter />
    </div>
  );
}
