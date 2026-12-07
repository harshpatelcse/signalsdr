"use client";

import { useEffect } from "react";
import { DIRECT_API_BASE, isLocalBrowser } from "@/lib/api";

/**
 * Quietly warms the Render backend via Vercel same-origin proxy on first page visit
 * and periodically every 8 minutes while the tab remains visible.
 */
export function BackendWarmer() {
  useEffect(() => {
    const pingUrl = isLocalBrowser() ? `${DIRECT_API_BASE}/ping` : "/api/backend-health";

    const pingOnce = () => {
      try {
        fetch(pingUrl, { method: "GET", cache: "no-store", keepalive: true }).catch(() => {});
      } catch {
        // Silent background warmup
      }
    };

    pingOnce();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        pingOnce();
      }
    }, 8 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  return null;
}
