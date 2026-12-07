"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Calculator, Check, Cpu, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

const PRICING_TIERS = [
  {
    name: "Free Starter",
    price: "$0",
    period: "/mo",
    desc: "Everything you need to validate your outbound ICP at $0 burn.",
    popular: false,
    dark: false,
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
    dark: false,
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
    dark: true,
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

const COMPARISON_ROWS = [
  { feature: "Active Campaigns", free: "1", growth: "Unlimited", agency: "Unlimited" },
  { feature: "Connected Subdomain Inboxes", free: "2", growth: "Up to 15", agency: "Unlimited" },
  { feature: "AI ICP Cross-Questions & Blueprint", free: "Included", growth: "Included", agency: "Multi-Client" },
  { feature: "MX + SMTP Lead Verification", free: "50/mo + Unlimited CSV", growth: "1,000+/mo", agency: "High Volume" },
  { feature: "BYOK LLM Keys (AES-256-GCM)", free: "Zero Markup", growth: "Zero Markup", agency: "Zero Markup" },
  { feature: "SPF / DKIM / DMARC Guardrails", free: "Included", growth: "Included", agency: "Included" },
  { feature: "Cursor IMAP & Stop-on-Reply", free: "Included", growth: "Priority Sync", agency: "Dedicated Queue" },
];

export function PricingInteractive() {
  const [inboxes, setInboxes] = useState(3);
  const [dailyCap, setDailyCap] = useState(25);

  const dailyTotal = inboxes * dailyCap;
  const monthlyWorkdays = dailyTotal * 22;
  const legacyStackCost = 285 + (inboxes > 2 ? (inboxes - 2) * 30 : 0);

  return (
    <>
      {/* Pricing Tiers Grid */}
      <section className="py-16 lg:py-24 poster-cream-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-stretch">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-3xl border-2 border-[#14121B] p-6 sm:p-8 flex flex-col justify-between ${
                  tier.popular
                    ? "bg-[#FFFDF2] shadow-[9px_9px_0px_#FF4D24]"
                    : tier.dark
                    ? "bg-[#14121B] text-[#FAF7F0] shadow-[8px_8px_0px_#4B2BFF]"
                    : "bg-white shadow-[6px_6px_0px_#14121B]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className={`font-display text-xl font-extrabold ${
                        tier.dark ? "text-[#FAF7F0]" : "text-[#14121B]"
                      }`}
                    >
                      {tier.name}
                    </h2>
                    {tier.popular && <Badge variant="amber">Most Popular</Badge>}
                    {tier.dark && <Badge variant="darkCobalt">Multi-Client</Badge>}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span
                      className={`font-display text-4xl font-extrabold tracking-tight tabular-nums ${
                        tier.dark ? "text-[#FFD22B]" : "text-[#14121B]"
                      }`}
                    >
                      {tier.price}
                    </span>
                    <span
                      className={`text-sm font-medium ${
                        tier.dark ? "text-[#B8B3CC]" : "text-[#4D4A5E]"
                      }`}
                    >
                      {tier.period}
                    </span>
                  </div>
                  <p
                    className={`mt-3 text-sm ${
                      tier.dark ? "text-[#B8B3CC]" : "text-[#4D4A5E]"
                    }`}
                  >
                    {tier.desc}
                  </p>

                  <ul
                    className={`mt-6 space-y-3 border-t-2 pt-6 text-sm ${
                      tier.dark
                        ? "border-[#322E42] text-[#E7E3F3]"
                        : "border-[#14121B]/10 text-[#14121B]"
                    }`}
                  >
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            tier.dark ? "text-[#14EB9B]" : "text-[#055C42]"
                          }`}
                          strokeWidth={2.5}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Button
                    variant={tier.popular ? "default" : tier.dark ? "mint" : "outline"}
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

      {/* Interactive Volume & BYOK Savings Calculator */}
      <section className="py-16 lg:py-24 poster-grid-bg border-b-2 border-[#14121B]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <Badge variant="cobalt">
              <Calculator className="h-3 w-3" />
              CAPACITY &amp; SAVINGS ESTIMATOR
            </Badge>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#14121B]">
              Calculate Safe Subdomain Outbound Volume
            </h2>
            <p className="text-sm sm:text-base text-[#4D4A5E] leading-relaxed">
              Instead of risking one primary inbox with high blasts, scale safely by spreading 20–30 sends/day across multiple subdomains—and pair free Brevo (300/day), Resend (100/day), or Gmail OAuth inboxes with BYOK LLMs.
            </p>

            <div className="rounded-2xl border-2 border-[#14121B] bg-white p-6 shadow-[5px_5px_0px_#14121B] space-y-5">
              <div className="space-y-2">
                <div className="flex justify-between text-sm font-bold text-[#14121B]">
                  <label htmlFor="calc-inboxes">Connected Subdomain Inboxes</label>
                  <span className="font-mono text-[#4B2BFF]">{inboxes} inboxes</span>
                </div>
                <input
                  id="calc-inboxes"
                  type="range"
                  min={1}
                  max={15}
                  value={inboxes}
                  onChange={(e) => setInboxes(Number(e.target.value))}
                  className="w-full accent-[#FF4D24] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm font-bold text-[#14121B]">
                  <label htmlFor="calc-cap">Daily Cap Per Inbox</label>
                  <span className="font-mono text-[#055C42]">{dailyCap} emails/day</span>
                </div>
                <input
                  id="calc-cap"
                  type="range"
                  min={10}
                  max={50}
                  step={5}
                  value={dailyCap}
                  onChange={(e) => setDailyCap(Number(e.target.value))}
                  className="w-full accent-[#4B2BFF] cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl border-2 border-[#14121B] poster-void-grid p-6 sm:p-8 text-[#FAF7F0] shadow-[8px_8px_0px_#FF4D24] space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-4">
                <p className="font-mono text-[11px] text-[#B8B3CC]">SAFE DAILY VOLUME</p>
                <p className="mt-1 font-display text-3xl font-extrabold text-[#FFD22B] tabular-nums">
                  {dailyTotal}
                </p>
                <p className="text-xs text-[#B8B3CC]">emails / day</p>
              </div>
              <div className="rounded-2xl border border-[#363248] bg-[#1D1A27] p-4">
                <p className="font-mono text-[11px] text-[#B8B3CC]">MONTHLY OUTREACH</p>
                <p className="mt-1 font-display text-3xl font-extrabold text-[#14EB9B] tabular-nums">
                  {monthlyWorkdays.toLocaleString()}
                </p>
                <p className="text-xs text-[#B8B3CC]">22 business days</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#363248] bg-[#12101A] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#B8B3CC]">Legacy 4-tool stack equivalent</span>
                <span className="font-mono font-bold text-[#FF8C70] line-through">
                  ${legacyStackCost}+/mo
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-white">Recommended SignalSDR Tier</span>
                <span className="font-mono text-[#14EB9B]">
                  {inboxes <= 2 ? "Free Starter ($0/mo)" : "Growth ($39/mo)"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#B8B3CC]">
              <Cpu className="h-4 w-4 text-[#FFD22B] shrink-0" />
              <span>
                Waterfall priority: BYOK Keys &rarr; Gemini Free &rarr; Groq Free &rarr; OpenRouter :free &rarr; Cloudflare AI
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Full Feature Comparison Table */}
      <section className="py-16 lg:py-24 poster-grid-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 mb-6">
            <Layers className="h-5 w-5 text-[#4B2BFF]" />
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#14121B]">
              Complete Plan Comparison
            </h2>
          </div>

          <div className="overflow-x-auto rounded-3xl border-2 border-[#14121B] bg-white shadow-[6px_6px_0px_#14121B]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[#14121B] bg-[#F3EDE0]">
                  <th className="p-4 font-display font-extrabold text-[#14121B]">Capability</th>
                  <th className="p-4 font-display font-extrabold text-[#14121B]">Free Starter ($0)</th>
                  <th className="p-4 font-display font-extrabold text-[#4B2BFF]">Growth ($39)</th>
                  <th className="p-4 font-display font-extrabold text-[#14121B]">Agency ($129)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14121B]/10">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-[#FAF7F0]">
                    <td className="p-4 font-bold text-[#14121B]">{row.feature}</td>
                    <td className="p-4 font-medium text-[#4D4A5E]">{row.free}</td>
                    <td className="p-4 font-bold text-[#14121B]">{row.growth}</td>
                    <td className="p-4 font-medium text-[#4D4A5E]">{row.agency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
