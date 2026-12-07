"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Globe, Lock, MailCheck, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function HeroPipelineShowcase() {
  const [showRawPrompt, setShowRawPrompt] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="mt-12 rounded-2xl border border-zinc-800 bg-[#09090B] p-4 sm:p-6 shadow-2xl shadow-slate-900/15"
    >
      {/* Window chrome bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="ml-2 font-mono text-xs text-zinc-400">
            autonomous-pipeline · acme-cloud-outbound
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="darkEmerald">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live Pipeline Sync Active
          </Badge>
        </div>
      </div>

      {/* 3-Column Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-left">
        {/* Column 1: Business URL + AI Cross-Questions -> ICP Locked */}
        <div className="rounded-xl border border-zinc-800 bg-[#18181B] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                <Globe className="h-3.5 w-3.5 text-blue-400" strokeWidth={1.5} />
                01 · CONTEXT & ICP
              </span>
              <Badge variant="darkEmerald">
                <Lock className="h-3 w-3" strokeWidth={1.5} />
                ICP Locked
              </Badge>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-zinc-300 truncate">
              https://acmecloud.io/pricing
            </div>

            <div className="space-y-2 text-xs">
              <div className="rounded-lg border border-zinc-800/90 bg-zinc-900/90 p-2.5">
                <p className="text-zinc-400">AI Cross-Question 3/5</p>
                <p className="mt-1 font-medium text-zinc-100">
                  Who approves outbound tooling in your target accounts?
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-blue-600/20 border border-blue-500/40 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                    VP Sales / RevOps
                  </span>
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Founder
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-zinc-800 pt-3 flex items-center justify-between text-xs text-zinc-400">
            <span>Target: US B2B SaaS · 20–200 FTE</span>
            <span className="font-mono text-emerald-400">48 Verified</span>
          </div>
        </div>

        {/* Column 2: Personalized Cold Email Draft with JetBrains Mono variables */}
        <div className="rounded-xl border border-zinc-800 bg-[#18181B] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-blue-400" strokeWidth={1.5} />
                02 · CUSTOM AI COPY
              </span>
              <button
                type="button"
                onClick={() => setShowRawPrompt((p) => !p)}
                className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300 hover:bg-zinc-700 transition-colors cursor-pointer"
              >
                {showRawPrompt ? "Show Draft" : "Show Prompt"}
              </button>
            </div>

            {showRawPrompt ? (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-300 space-y-2">
                <p>
                  Hook on{" "}
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300">
                    {"{{company_insight}}"}
                  </span>{" "}
                  for{" "}
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300">
                    {"{{first_name}}"}
                  </span>
                  .
                </p>
                <p>
                  Connect to{" "}
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                    {"{{value_prop}}"}
                  </span>{" "}
                  under 95 words. End with{" "}
                  <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300">
                    {"{{cta}}"}
                  </span>
                  .
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3.5 text-xs leading-relaxed text-zinc-200 space-y-2">
                <div className="border-b border-zinc-800 pb-2 font-mono text-[11px] text-zinc-400">
                  Subj: <span className="text-zinc-100">outbound ramp at LatticeFlow</span>
                </div>
                <p>Hi Maya,</p>
                <p>
                  Noticed{" "}
                  <span className="rounded bg-blue-500/15 border border-blue-500/30 px-1 font-mono text-[11px] text-blue-300">
                    {"{{company_insight: hiring 3 AEs without SDR support}}"}
                  </span>
                  . Most Series A teams burn 4 tools just to verify leads and protect domain health.
                </p>
                <p>
                  Worth sharing how we spin up subdomain outreach in 10 minutes?
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-zinc-800 pt-3 flex items-center justify-between text-xs text-zinc-400">
            <span>Plain-text · 64 words</span>
            <span className="font-mono text-emerald-400">0 Spam Triggers</span>
          </div>
        </div>

        {/* Column 3: Subdomain Rotation + SPF/DKIM Pass + Reply Detected */}
        <div className="rounded-xl border border-zinc-800 bg-[#18181B] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.5} />
                03 · ROTATION & AUTO-STOP
              </span>
              <Badge variant="darkEmerald">SPF / DKIM Pass</Badge>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs">
                <span className="font-mono text-zinc-200">alex@tryacme.com</span>
                <span className="text-emerald-400 font-mono">14 / 30</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs">
                <span className="font-mono text-zinc-200">alex@getacme.com</span>
                <span className="text-emerald-400 font-mono">12 / 30</span>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <MailCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                Reply Detected — Follow-up Stopped
              </div>
              <p className="text-zinc-300">
                Maya (LatticeFlow): &ldquo;Yes, send a calendar link for Thursday.&rdquo;
              </p>
              <p className="font-mono text-[11px] text-emerald-400/90">
                Step 2 &amp; Step 3 automatically cancelled
              </p>
            </div>
          </div>

          <div className="border-t border-zinc-800 pt-3 flex items-center justify-between text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.5} />
              Sticky thread active
            </span>
            <span className="font-mono text-zinc-300">0% Bounce</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
