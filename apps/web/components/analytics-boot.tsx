"use client";

import { useEffect } from "react";
import { initAnalytics } from "@/lib/analytics";

export function AnalyticsBoot() {
  useEffect(() => {
    initAnalytics();
  }, []);
  return null;
}
