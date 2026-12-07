import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { BRAND } from "@/lib/brand";

export function SiteFooter() {
  return (
    <footer className="border-t-2 border-[#14121B] bg-[#F3EDE0] py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-3">
            <Link href="/" className="inline-flex">
              <BrandLogo />
            </Link>
            <p className="max-w-xs text-sm text-[#4D4A5E] leading-relaxed">
              All-in-one autonomous B2B AI SDR built for deliverability-first founders, agencies, and lean sales teams.
            </p>
            <div className="pt-1">
              <Link
                href="/guides"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#14121B] bg-[#FFD22B] px-3 py-1.5 text-xs font-extrabold text-[#14121B] shadow-[3px_3px_0px_#14121B] transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                Explore All 11 Guides &rarr;
              </Link>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8 text-sm">
            <div>
              <h4 className="font-display font-bold text-[#14121B]">Product</h4>
              <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                <li>
                  <Link href="/how-it-works" className="hover:text-[#D8310E] font-medium">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/prompt-studio" className="hover:text-[#D8310E] font-medium">
                    Prompt Studio
                  </Link>
                </li>
                <li>
                  <Link href="/deliverability" className="hover:text-[#D8310E] font-medium">
                    Deliverability
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-[#D8310E] font-medium">
                    Pricing
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-[#14121B]">Workspace</h4>
              <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                <li>
                  <Link href="/signup" className="hover:text-[#D8310E] font-medium">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-[#D8310E] font-medium">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link href="/icp-interview" className="hover:text-[#D8310E] font-medium">
                    ICP Interview
                  </Link>
                </li>
                <li>
                  <Link href="/dns-checker" className="hover:text-[#D8310E] font-medium">
                    DNS Checker
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-[#14121B]">Guides</h4>
              <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                <li>
                  <Link href="/guides" className="hover:text-[#D8310E] font-medium">
                    All Playbooks
                  </Link>
                </li>
                <li>
                  <Link href="/guides/how-it-works" className="hover:text-[#D8310E] font-medium">
                    Pipeline Guide
                  </Link>
                </li>
                <li>
                  <Link href="/guides/prompt-studio" className="hover:text-[#D8310E] font-medium">
                    Prompt Guide
                  </Link>
                </li>
                <li>
                  <Link href="/guides/dns-checker" className="hover:text-[#D8310E] font-medium">
                    DNS Setup Guide
                  </Link>
                </li>
                <li>
                  <Link href="/guides/icp-interview" className="hover:text-[#D8310E] font-medium">
                    ICP Lock Guide
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-bold text-[#14121B]">Legal</h4>
              <ul className="mt-3 space-y-2.5 text-[#4D4A5E]">
                <li>
                  <Link href="/privacy" className="hover:text-[#D8310E] font-medium">
                    Privacy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-[#D8310E] font-medium">
                    Terms
                  </Link>
                </li>
                <li>
                  <Link href="/anti-spam" className="hover:text-[#D8310E] font-medium">
                    Anti-Spam Policy
                  </Link>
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
  );
}
