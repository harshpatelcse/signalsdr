"use client";

import React from "react";
import Link from "next/link";
import * as Accordion from "@radix-ui/react-accordion";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/marketing/site-footer";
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

export function FaqAndFooter() {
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
          <div className="mt-8 flex flex-wrap justify-center gap-3">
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
            <Button size="lg" variant="outline" asChild>
              <Link href="/guides">Browse Setup Guides</Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
