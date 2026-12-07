"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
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
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="flex justify-center">
          <BrandLogo />
        </div>

        <div className="mt-6">
          {status === "loading" && (
            <div className="flex flex-col items-center gap-3 text-slate-600">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <p className="text-sm">Processing your opt-out preference...</p>
            </div>
          )}

          {status === "done" && (
            <div className="space-y-3">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" strokeWidth={1.5} />
              <h1 className="font-display text-xl font-semibold text-slate-900">
                Unsubscribed Successfully
              </h1>
              {email && (
                <p className="font-mono text-xs text-slate-500">{email}</p>
              )}
              <p className="text-sm text-slate-600">{message}</p>
            </div>
          )}

          {status === "error" && (
            <div className="space-y-3">
              <XCircle className="mx-auto h-10 w-10 text-red-500" strokeWidth={1.5} />
              <h1 className="font-display text-xl font-semibold text-slate-900">
                Opt-Out Link Invalid
              </h1>
              <p className="text-sm text-slate-600">{message}</p>
            </div>
          )}
        </div>

        <div className="mt-8 border-t border-slate-100 pt-4">
          <Link href="/" className="text-xs font-medium text-blue-600 hover:text-blue-700">
            Return to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
