"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export function ApiStatusBanner() {
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    fetch(`${API_BASE}/health`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) setUnreachable(true);
      })
      .catch(() => {
        setUnreachable(true);
      })
      .finally(() => clearTimeout(timer));

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  if (!unreachable) return null;

  return (
    <div className="mb-5 rounded-xl border-2 border-[#14121B] bg-[#FFF7D6] p-3.5 text-left text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] flex items-start gap-2.5">
      <AlertCircle className="h-4 w-4 shrink-0 text-[#D8310E] mt-0.5" strokeWidth={2} />
      <div>
        <p className="font-bold">Backend API not reachable at {API_BASE}</p>
        <p className="mt-0.5 text-[#4D4A5E]">
          Start the FastAPI backend via <code className="font-mono font-semibold text-[#14121B]">docker compose up -d</code> locally or set{" "}
          <code className="font-mono font-semibold text-[#14121B]">NEXT_PUBLIC_API_URL</code> in your Vercel environment variables.
        </p>
      </div>
    </div>
  );
}
