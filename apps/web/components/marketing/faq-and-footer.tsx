"use client";

import React, { useState } from "react";
import Link from "next/link";
import * as Accordion from "@radix-ui/react-accordion";
import { ArrowRight, ChevronDown, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { trackEvent } from "@/lib/analytics";

const FAQS = [
  {
    q: "Will cold outreach hurt my main company domain?",
    a: "No. SignalSDR enforces subdomain isolation (such as alex@trycompany.com or alex@getcompany.com), validates SPF, DKIM, and DMARC records on connection, caps daily volume per inbox (20–30 emails/day default), and pauses sending automatically if bounce rate crosses 5%.",
  },
  {
    q: "How is the Free plan actually free?",
    a: "Our MVP runs on open-source infrastructure and a resilient multi-provider free LLM waterfall (Google Gemini Free, Groq Free, OpenRouter :free, and Cloudflare Workers AI), paired with built-in dnspython MX/SMTP verification and Bring-Your-Own-Inbox.",
  },
  {
    q: "What happens when a prospect replies?",
    a: "Our cursor-based IMAP sync polls your active inboxes every 5–10 minutes using In-Reply-To and References headers. Legitimate replies immediately update the lead to REPLIED, appear in your Unified Reply view, and cancel every queued follow-up step—while filtering out Out-of-Office auto-replies.",
  },
  {
    q: "Can I edit the AI prompts and review emails before sending?",
    a: "Yes. Inside the Custom AI Prompt Studio, you control both the system instructions and dynamic variable prompt ({{first_name}}, {{company_summary}}, {{value_prop}}, {{cta}}). You can preview, edit, or regenerate sample drafts before launching any campaign.",
  },
  {
    q: "Can I upload my own CSV lead list instead of auto-discovery?",
    a: "Yes. Upload any CSV file and SignalSDR automatically maps your columns, deduplicates emails against your workspace and Global Suppression List, enriches company context, and runs MX/SMTP verification before drafting.",
  },
  {
    q: "Is this compliant with CAN-SPAM, GDPR, and India DPDP?",
    a: "Every email includes clear sender identification, RFC 8058 one-click unsubscribe headers plus a plain-text opt-out link, automatic STOP/unsubscribe reply handling, and a workspace-wide Global Suppression List.",
  },
];

const LEGAL_COPY: Record<string, { title: string; body: string }> = {
  privacy: {
    title: "Privacy Policy",
    body: "SignalSDR encrypts all SMTP/IMAP credentials and BYOK API keys at rest using AES-256-GCM. Prospect data and campaign analytics are strictly isolated per workspace via PostgreSQL Row-Level Security (RLS) and are never shared or sold to third-party data brokers.",
  },
  terms: {
    title: "Terms of Service",
    body: "Users are responsible for connecting properly authenticated subdomain inboxes and honoring opt-out requests. SignalSDR enforces daily per-inbox caps, mandatory DNS checks, and automatic bounce protection to maintain healthy sender ecosystems.",
  },
  antispam: {
    title: "Anti-Spam & Compliance Policy",
    body: "All outbound campaigns dispatched through SignalSDR include RFC-compliant List-Unsubscribe headers, an instant one-click opt-out link, automatic STOP reply suppression, and zero tolerance for deceptive headers or unverified bulk blasts.",
  },
};

export function FaqAndFooter() {
  const [legalModal, setLegalModal] = useState<keyof typeof LEGAL_COPY | null>(null);

  return (
    <>
      {/* Section 8: FAQ Accordion */}
      <section className="py-24 lg:py-32 poster-grid-bg">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-[#14121B]">
              Frequently Asked Questions
            </h2>
            <p className="mt-3 text-base text-[#4D4A5E]">
              Clear answers on deliverability, free-tier limits, and compliance.
            </p>
          </div>

          <Accordion.Root
            type="single"
            collapsible
            className="mt-10 divide-y-2 divide-[#14121B]/15 rounded-3xl border-2 border-[#14121B] bg-white px-6 shadow-[7px_7px_0px_#14121B]"
            onValueChange={(val) => {
              if (val) trackEvent("faq_expanded", { question: val });
            }}
          >
            {FAQS.map((item, idx) => (
              <Accordion.Item key={item.q} value={`faq-${idx}`} className="py-1">
                <Accordion.Header>
                  <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-5 text-left text-base font-bold text-[#14121B] transition-colors hover:text-[#4B2BFF] cursor-pointer">
                    <span>{item.q}</span>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#14121B] bg-[#FAF7F0] text-[#14121B] transition-colors group-data-[state=open]:bg-[#FFD22B]">
                      <ChevronDown
                        className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180"
                        strokeWidth={2.2}
                      />
                    </span>
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="pb-5 text-sm leading-relaxed text-[#4D4A5E]">
                  {item.a}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </div>
      </section>

      {/* Section 9: Final CTA Poster Banner */}
      <section className="pb-24 px-4 sm:px-6 lg:px-8 poster-grid-bg">
        <div className="mx-auto max-w-7xl rounded-3xl border-2 border-[#14121B] bg-[#4B2BFF] px-6 py-16 sm:px-12 sm:py-20 text-center shadow-[10px_10px_0px_#14121B] relative overflow-hidden">
          <div className="inline-flex items-center rounded-full border-2 border-[#14121B] bg-[#FFD22B] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]">
            READY IN UNDER 10 MINUTES
          </div>
          <h2 className="mx-auto mt-6 max-w-3xl font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-white leading-[1.08]">
            Launch Your First Autonomous Outbound Campaign Today
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base text-[#EAE6FF]">
            Drop your website URL, answer 5 smart questions, and start booking qualified B2B replies without burning your main domain.
          </p>
          <div className="mt-8 flex justify-center">
            <Button
              size="lg"
              asChild
              onClick={() => trackEvent("cta_start_free_clicked", { location: "final_cta" })}
            >
              <Link href="/signup">
                Start Free Now
                <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t-2 border-[#14121B] bg-[#F3EDE0] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <BrandLogo />
              <p className="max-w-xs text-sm text-[#4D4A5E] leading-relaxed">
                All-in-one autonomous B2B AI SDR built for deliverability-first founders, agencies, and lean sales teams.
              </p>
            </div>

            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
              <div>
                <h4 className="font-display font-bold text-[#14121B]">Product</h4>
                <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                  <li><a href="#how-it-works" className="hover:text-[#D8310E] font-medium">How It Works</a></li>
                  <li><a href="#features" className="hover:text-[#D8310E] font-medium">Prompt Studio</a></li>
                  <li><a href="#deliverability" className="hover:text-[#D8310E] font-medium">Deliverability</a></li>
                  <li><a href="#pricing" className="hover:text-[#D8310E] font-medium">Pricing</a></li>
                </ul>
              </div>
              <div>
                <h4 className="font-display font-bold text-[#14121B]">Workspace</h4>
                <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                  <li><Link href="/signup" className="hover:text-[#D8310E] font-medium">Create Account</Link></li>
                  <li><Link href="/login" className="hover:text-[#D8310E] font-medium">Sign In</Link></li>
                  <li><Link href="/onboarding" className="hover:text-[#D8310E] font-medium">ICP Interview</Link></li>
                  <li><Link href="/inboxes" className="hover:text-[#D8310E] font-medium">DNS Checker</Link></li>
                </ul>
              </div>
              <div>
                <h4 className="font-display font-bold text-[#14121B]">Legal</h4>
                <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                  <li>
                    <button type="button" onClick={() => setLegalModal("privacy")} className="hover:text-[#D8310E] font-medium cursor-pointer">
                      Privacy
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => setLegalModal("terms")} className="hover:text-[#D8310E] font-medium cursor-pointer">
                      Terms
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => setLegalModal("antispam")} className="hover:text-[#D8310E] font-medium cursor-pointer">
                      Anti-Spam Policy
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t-2 border-[#14121B]/15 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-medium text-[#4D4A5E]">
            <p>&copy; {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
            <p>CAN-SPAM · GDPR · India DPDP 2023 Compliant Outbound Engine</p>
          </div>
        </div>
      </footer>

      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14121B]/70 p-4 backdrop-blur-xs"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 border-[#14121B] bg-[#FAF7F0] p-6 shadow-[8px_8px_0px_#14121B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-[#14121B]">
                {LEGAL_COPY[legalModal].title}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-lg border-2 border-[#14121B] bg-white p-1.5 text-[#14121B] hover:bg-[#FFD22B] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#4D4A5E]">
              {LEGAL_COPY[legalModal].body}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
