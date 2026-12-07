"use client";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Globe, Lock, MailCheck, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function HeroPipelineShowcase() {
  const [showRawPrompt, setShowRawPrompt] = useState(false);
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="mt-12 rounded-3xl border-2 border-[#14121B] poster-void-grid p-4 sm:p-6 shadow-[10px_10px_0px_#4B2BFF]"
    >
      {/* Poster Print Chrome Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#322E42] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="h-3 w-3 rounded-full bg-[#FF4D24] border border-[#FAF7F0]/30" />
          <span className="h-3 w-3 rounded-full bg-[#FFD22B] border border-[#FAF7F0]/30" />
          <span className="h-3 w-3 rounded-full bg-[#14EB9B] border border-[#FAF7F0]/30" />
          <span className="ml-2 rounded-md bg-[#1D1A27] border border-[#322E42] px-2.5 py-0.5 font-mono text-xs text-[#D8D3E8]">
            autonomous-pipeline · acme-cloud-outbound
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="darkEmerald">
            <span className="h-1.5 w-1.5 rounded-full bg-[#14EB9B] animate-pulse" />
            Live Pipeline Sync Active
          </Badge>
        </div>
      </div>

      {/* 3-Column Poster Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-left">
        {/* Column 1: Business URL + AI Cross-Questions -> ICP Locked */}
        <div className="rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#4B2BFF]" />
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                <Globe className="h-3.5 w-3.5 text-[#FFD22B]" strokeWidth={1.8} />
                01 · CONTEXT &amp; ICP
              </span>
              <Badge variant="darkEmerald">
                <Lock className="h-3 w-3" strokeWidth={1.8} />
                ICP Locked
              </Badge>
            </div>

            <div className="rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 font-mono text-xs text-[#FAF7F0] truncate">
              https://acmecloud.io/pricing
            </div>

            <div className="space-y-2 text-xs">
              <div className="rounded-xl border border-[#363248] bg-[#161420] p-3">
                <p className="font-mono text-[11px] text-[#FFD22B]">AI Cross-Question 3/5</p>
                <p className="mt-1 font-semibold text-[#FAF7F0]">
                  Who approves outbound tooling in your target accounts?
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-[#4B2BFF] border border-[#8C78FF] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    VP Sales / RevOps
                  </span>
                  <span className="rounded-full bg-[#272336] border border-[#3D3752] px-2.5 py-0.5 text-[11px] text-[#B8B3CC]">
                    Founder
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
            <span>Target: US B2B SaaS · 20-200 FTE</span>
            <span className="font-mono font-bold text-[#14EB9B]">48 Verified</span>
          </div>
        </div>

        {/* Column 2: Personalized Cold Email Draft with JetBrains Mono variables */}
        <div className="rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#FF4D24]" />
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                <Sparkles className="h-3.5 w-3.5 text-[#FF4D24]" strokeWidth={1.8} />
                02 · CUSTOM AI COPY
              </span>
              <button
                type="button"
                onClick={() => setShowRawPrompt((p) => !p)}
                className="rounded-lg border border-[#14121B] bg-[#FFD22B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#14121B] hover:bg-[#FFE066] transition-colors cursor-pointer"
              >
                {showRawPrompt ? "Show Draft" : "Show Prompt"}
              </button>
            </div>

            {showRawPrompt ? (
              <div className="rounded-xl border border-[#363248] bg-[#12101A] p-3.5 font-mono text-xs leading-relaxed text-[#E7E3F3] space-y-2">
                <p>
                  Hook on{" "}
                  <span className="rounded bg-[#FF4D24]/25 border border-[#FF4D24]/50 px-1.5 py-0.5 text-[#FF8C70]">
                    {"{{company_insight}}"}
                  </span>{" "}
                  for{" "}
                  <span className="rounded bg-[#4B2BFF]/35 border border-[#8C78FF]/50 px-1.5 py-0.5 text-[#D8D0FF]">
                    {"{{first_name}}"}
                  </span>
                  .
                </p>
                <p>
                  Connect to{" "}
                  <span className="rounded bg-[#14EB9B]/20 border border-[#14EB9B]/45 px-1.5 py-0.5 text-[#14EB9B]">
                    {"{{value_prop}}"}
                  </span>{" "}
                  under 95 words. End with{" "}
                  <span className="rounded bg-[#FFD22B]/20 border border-[#FFD22B]/45 px-1.5 py-0.5 text-[#FFD22B]">
                    {"{{cta}}"}
                  </span>
                  .
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#363248] bg-[#12101A] p-3.5 text-xs leading-relaxed text-[#E7E3F3] space-y-2">
                <div className="border-b border-[#322E42] pb-2 font-mono text-[11px] text-[#B8B3CC]">
                  Subj: <span className="text-[#FAF7F0] font-semibold">outbound ramp at LatticeFlow</span>
                </div>
                <p>Hi Maya,</p>
                <p>
                  Noticed{" "}
                  <span className="rounded bg-[#FF4D24]/20 border border-[#FF4D24]/45 px-1 font-mono text-[11px] text-[#FF8C70]">
                    {"{{company_insight: hiring 3 AEs without SDR support}}"}
                  </span>
                  . Most Series A teams burn 4 tools just to verify leads and protect domain health.
                </p>
                <p className="text-[#FAF7F0]">
                  Worth sharing how we spin up subdomain outreach in 10 minutes?
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
            <span>Plain-text · 64 words</span>
            <span className="font-mono font-bold text-[#14EB9B]">0 Spam Triggers</span>
          </div>
        </div>

        {/* Column 3: Subdomain Rotation + SPF/DKIM Pass + Reply Detected */}
        <div className="rounded-2xl border-2 border-[#363248] bg-[#1D1A27] p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#14EB9B]" />
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#C8C2DC]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#14EB9B]" strokeWidth={1.8} />
                03 · ROTATION &amp; STOP
              </span>
              <Badge variant="darkEmerald">SPF / DKIM Pass</Badge>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 text-xs">
                <span className="font-mono text-[#FAF7F0]">alex@tryacme.com</span>
                <span className="text-[#14EB9B] font-mono font-bold tabular-nums">14 / 30</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#363248] bg-[#12101A] px-3 py-2 text-xs">
                <span className="font-mono text-[#FAF7F0]">alex@getacme.com</span>
                <span className="text-[#FFD22B] font-mono font-bold tabular-nums">12 / 30</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#14EB9B]/45 bg-[#14EB9B]/12 p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#14EB9B]">
                <MailCheck className="h-3.5 w-3.5" strokeWidth={2} />
                Reply Detected — Follow-up Stopped
              </div>
              <p className="text-[#FAF7F0]">
                Maya (LatticeFlow): &ldquo;Yes, send a calendar link for Thursday.&rdquo;
              </p>
              <p className="font-mono text-[11px] text-[#14EB9B]">
                Step 2 &amp; Step 3 automatically cancelled
              </p>
            </div>
          </div>

          <div className="border-t border-[#322E42] pt-3 flex items-center justify-between text-xs text-[#B8B3CC]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#14EB9B]" strokeWidth={1.8} />
              Sticky thread active
            </span>
            <span className="font-mono font-bold text-[#FAF7F0]">0% Bounce</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
