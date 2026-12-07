"use client";

import posthog from "posthog-js";

let initialized = false;

export function initAnalytics() {
  if (initialized || typeof window === "undefined") return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
  if (key) {
    posthog.init(key, {
      api_host: host,
      capture_pageview: true,
      persistence: "localStorage+cookie",
    });
    initialized = true;
  }
}

export function trackEvent(
  eventName:
    | "hero_url_submitted"
    | "cta_start_free_clicked"
    | "pricing_tier_clicked"
    | "faq_expanded"
    | "icp_locked"
    | "campaign_launched",
  props?: Record<string, unknown>
) {
  if (typeof window === "undefined") return;
  if (!initialized) initAnalytics();
  if (process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    posthog.capture(eventName, props);
  }
}
