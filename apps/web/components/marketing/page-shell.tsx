import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Button } from "@/components/ui/button";

export function MarketingPageShell({
  children,
  showCta = true,
  ctaTitle = "Launch Your First Autonomous Outbound Campaign Today",
  ctaSubtitle = "Drop your website URL, answer 5 smart questions, and start booking qualified B2B replies without burning your main domain.",
}: {
  children: React.ReactNode;
  showCta?: boolean;
  ctaTitle?: string;
  ctaSubtitle?: string;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F0] text-[#14121B]">
      <MarketingNavbar />
      <main className="flex-1">{children}</main>

      {showCta && (
        <section className="py-16 lg:py-20 px-4 sm:px-6 lg:px-8 poster-grid-bg border-t-2 border-[#14121B]">
          <div className="mx-auto max-w-7xl rounded-3xl border-2 border-[#14121B] bg-[#4B2BFF] px-6 py-14 sm:px-12 sm:py-16 text-center shadow-[10px_10px_0px_#14121B] relative overflow-hidden">
            <div className="inline-flex items-center rounded-full border-2 border-[#14121B] bg-[#FFD22B] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#14121B] shadow-[3px_3px_0px_#14121B]">
              READY IN UNDER 10 MINUTES
            </div>
            <h2 className="mx-auto mt-5 max-w-3xl font-display text-3xl md:text-5xl font-extrabold tracking-[-0.03em] text-white leading-[1.08]">
              {ctaTitle}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-[#EAE6FF]">
              {ctaSubtitle}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button size="lg" asChild>
                <Link href="/signup">
                  Start Free Now
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/guides">Browse All Guides</Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}
