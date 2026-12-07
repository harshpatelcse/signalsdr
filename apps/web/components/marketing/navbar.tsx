"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

const NAV_LINKS = [
  { label: "How It Works", href: "/how-it-works" },
  { label: "Prompt Studio", href: "/prompt-studio" },
  { label: "Deliverability", href: "/deliverability" },
  { label: "Pricing", href: "/pricing" },
  { label: "Guides", href: "/guides" },
];

export function MarketingNavbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  function isActive(href: string) {
    if (href === "/guides") {
      return pathname === "/guides" || pathname.startsWith("/guides/");
    }
    return pathname === href;
  }

  return (
    <header className="sticky top-0 z-50 h-[72px] w-full border-b-2 border-[#14121B] bg-[#FAF7F0]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B2BFF] rounded-lg transition-transform hover:scale-[1.02]"
        >
          <BrandLogo />
        </Link>

        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl border-2 px-3.5 py-1.5 text-sm font-bold transition-all duration-150 ${
                  active
                    ? "border-[#14121B] bg-[#FFD22B] text-[#14121B] shadow-[2px_2px_0px_#14121B]"
                    : "border-transparent text-[#14121B]/80 hover:bg-[#FFD22B]/70 hover:text-[#14121B]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Button variant={pathname === "/login" ? "secondary" : "ghost"} asChild>
            <Link href="/login">Sign In</Link>
          </Button>
          <Button
            asChild
            onClick={() => trackEvent("cta_start_free_clicked", { location: "navbar" })}
          >
            <Link href="/signup" className="group">
              Start Free
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                strokeWidth={2.2}
              />
            </Link>
          </Button>
        </div>

        <button
          type="button"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#14121B] bg-white text-[#14121B] shadow-[2px_2px_0px_#14121B] hover:bg-[#FFD22B] cursor-pointer"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? (
            <X className="h-5 w-5" strokeWidth={2} />
          ) : (
            <Menu className="h-5 w-5" strokeWidth={2} />
          )}
        </button>
      </div>

      {/* GPU-accelerated Scroll Progress Poster Ribbon */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: smoothProgress }}
        className="h-[3px] w-full origin-left bg-gradient-to-r from-[#FF4D24] via-[#FFD22B] to-[#4B2BFF]"
      />

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="md:hidden border-b-2 border-[#14121B] bg-[#FAF7F0] px-4 py-4 space-y-3 shadow-[0_8px_0_rgba(20,18,27,0.12)]"
          >
            <div className="flex flex-col space-y-1.5">
              {NAV_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-bold ${
                      active
                        ? "border-[#14121B] bg-[#FFD22B] text-[#14121B]"
                        : "border-transparent text-[#14121B] hover:border-[#14121B] hover:bg-[#FFD22B]/60"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="flex items-center gap-3 pt-3 border-t-2 border-[#14121B]/15">
              <Button variant="outline" className="flex-1" asChild>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  Sign In
                </Link>
              </Button>
              <Button
                className="flex-1"
                asChild
                onClick={() => {
                  setMobileOpen(false);
                  trackEvent("cta_start_free_clicked", { location: "mobile_nav" });
                }}
              >
                <Link href="/signup">Start Free</Link>
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
