"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopySnippet({
  label,
  language,
  content,
}: {
  label: string;
  language?: string;
  content: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in non-clipboard environments
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-[#14121B] bg-[#14121B] text-[#FAF7F0] shadow-[5px_5px_0px_#4B2BFF]">
      <div className="flex items-center justify-between gap-3 border-b border-[#322E42] bg-[#1D1A27] px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-bold text-[#FFD22B] truncate">
            {label}
          </span>
          {language && (
            <span className="rounded-md border border-[#363248] bg-[#12101A] px-2 py-0.5 font-mono text-[10px] uppercase text-[#B8B3CC]">
              {language}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#363248] bg-[#12101A] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FAF7F0] hover:border-[#14EB9B] hover:text-[#14EB9B] transition-colors cursor-pointer shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#14EB9B]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#E7E3F3] whitespace-pre-wrap break-words">
        {content}
      </pre>
    </div>
  );
}
