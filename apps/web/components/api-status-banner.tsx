"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { DIRECT_API_BASE, isLocalBrowser } from "@/lib/api";

async function probeHealth(url: string, timeoutMs: number, signal: AbortSignal): Promise<boolean> {
  const localCtrl = new AbortController();
  const onParentAbort = () => localCtrl.abort();
  signal.addEventListener("abort", onParentAbort, { once: true });
  const abortTimer = setTimeout(() => localCtrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: localCtrl.signal, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(abortTimer);
    signal.removeEventListener("abort", onParentAbort);
  }
}

export function ApiStatusBanner() {
  const [unreachable, setUnreachable] = useState(false);
  const [checkedTarget, setCheckedTarget] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function check() {
      const proxyUrl = isLocalBrowser() ? `${DIRECT_API_BASE}/health` : "/api/backend-health";
      setCheckedTarget(isLocalBrowser() ? DIRECT_API_BASE : window.location.origin);

      // Allow 12s first attempt (handles mobile 4G/5G latency and Render cold starts cleanly),
      // then retry once before alerting.
      if (await probeHealth(proxyUrl, 12000, controller.signal)) return;
      if (cancelled || controller.signal.aborted) return;

      await new Promise((r) => setTimeout(r, 1200));
      if (cancelled || controller.signal.aborted) return;

      if (await probeHealth(proxyUrl, 12000, controller.signal)) return;
      if (!isLocalBrowser() && DIRECT_API_BASE && (await probeHealth(`${DIRECT_API_BASE}/health`, 8000, controller.signal))) {
        return;
      }

      if (!cancelled && !controller.signal.aborted) {
        setUnreachable(true);
      }
    }

    check();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  if (!unreachable) return null;

  return (
    <div className="mb-5 rounded-xl border-2 border-[#14121B] bg-[#FFF7D6] p-3.5 text-left text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] flex items-start gap-2.5">
      <AlertCircle className="h-4 w-4 shrink-0 text-[#D8310E] mt-0.5" strokeWidth={2} />
      <div>
        <p className="font-bold">Backend API not reachable at {checkedTarget || DIRECT_API_BASE}</p>
        <p className="mt-0.5 text-[#4D4A5E]">
          Wait a few seconds for the free Render server to wake up and refresh the page, or verify{" "}
          <code className="font-mono font-semibold text-[#14121B]">NEXT_PUBLIC_API_URL</code> in Vercel.
        </p>
      </div>
    </div>
  );
}
