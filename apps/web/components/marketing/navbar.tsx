"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

const NAV_LINKS = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Deliverability", href: "#deliverability" },
  { label: "Pricing", href: "#pricing" },
];

export function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 h-[72px] w-full border-b-2 border-[#14121B] bg-[#FAF7F0]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B2BFF] rounded-lg"
        >
          <BrandLogo />
        </Link>

        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#14121B]/80 transition-colors hover:bg-[#FFD22B]/45 hover:text-[#14121B]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Button variant="ghost" asChild>
            <Link href="/login">Sign In</Link>
          </Button>
          <Button
            asChild
            onClick={() => trackEvent("cta_start_free_clicked", { location: "navbar" })}
          >
            <Link href="/signup">
              Start Free
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
            </Link>
          </Button>
        </div>

        <button
          type="button"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#14121B] bg-white text-[#14121B] shadow-[2px_2px_0px_#14121B] hover:bg-[#FFD22B] cursor-pointer"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" strokeWidth={2} />
          ) : (
            <Menu className="h-5 w-5" strokeWidth={2} />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-b-2 border-[#14121B] bg-[#FAF7F0] px-4 py-4 space-y-3 shadow-[0_8px_0_rgba(20,18,27,0.12)]">
          <div className="flex flex-col space-y-1.5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl border border-transparent px-3.5 py-2.5 text-sm font-bold text-[#14121B] hover:border-[#14121B] hover:bg-[#FFD22B]/50"
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-3 border-t-2 border-[#14121B]/15">
            <Button variant="outline" className="flex-1" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button
              className="flex-1"
              asChild
              onClick={() => trackEvent("cta_start_free_clicked", { location: "mobile_nav" })}
            >
              <Link href="/signup">Start Free</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
