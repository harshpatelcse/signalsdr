"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { apiRequest } from "@/lib/api";

export default function UnsubscribePage() {
  const params = useParams<{ token: string }>();
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!params?.token) return;
    apiRequest<{ status: string; email: string; message: string }>(
      `/api/v1/unsubscribe/${encodeURIComponent(params.token)}`
    )
      .then((res) => {
        setStatus("done");
        setEmail(res.email);
        setMessage(res.message);
      })
      .catch((err: any) => {
        setStatus("error");
        setMessage(err.message || "Invalid or expired unsubscribe link.");
      });
  }, [params?.token]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F0] text-[#14121B]">
      <MarketingNavbar />
      <main className="flex-1 poster-grid-bg flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-md rounded-3xl border-2 border-[#14121B] bg-white p-8 text-center shadow-[8px_8px_0px_#14121B]">
          <div className="flex justify-center">
            <BrandLogo />
          </div>

          <div className="mt-6">
            {status === "loading" && (
              <div className="flex flex-col items-center gap-3 text-[#4D4A5E]">
                <Loader2 className="h-8 w-8 animate-spin text-[#4B2BFF]" />
                <p className="text-sm font-medium">Processing your opt-out preference...</p>
              </div>
            )}

            {status === "done" && (
              <div className="space-y-3">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#055C42]" strokeWidth={2} />
                <h1 className="font-display text-xl font-extrabold text-[#14121B]">
                  Unsubscribed Successfully
                </h1>
                {email && (
                  <p className="font-mono text-xs font-semibold text-[#4D4A5E]">{email}</p>
                )}
                <p className="text-sm text-[#4D4A5E]">{message}</p>
              </div>
            )}

            {status === "error" && (
              <div className="space-y-3">
                <XCircle className="mx-auto h-10 w-10 text-[#BE123C]" strokeWidth={2} />
                <h1 className="font-display text-xl font-extrabold text-[#14121B]">
                  Opt-Out Link Invalid
                </h1>
                <p className="text-sm text-[#4D4A5E]">{message}</p>
              </div>
            )}
          </div>

          <div className="mt-8 border-t-2 border-[#14121B]/10 pt-4 flex items-center justify-center gap-4">
            <Link href="/" className="text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] underline">
              Return to homepage
            </Link>
            <Link href="/anti-spam" className="text-xs font-bold text-[#4D4A5E] hover:text-[#14121B] underline">
              Anti-Spam Policy
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
