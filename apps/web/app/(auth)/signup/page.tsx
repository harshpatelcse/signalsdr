"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen, Loader2, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ApiStatusBanner } from "@/components/api-status-banner";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest, setAuthToken } from "@/lib/api";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrlParam = searchParams.get("url");

  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ access_token: string }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          workspace_name: workspaceName || undefined,
          email,
          password,
        }),
      });
      setAuthToken(res.access_token);
      if (nextUrlParam) {
        router.push(`/onboarding?url=${encodeURIComponent(nextUrlParam)}`);
      } else {
        router.push("/onboarding");
      }
    } catch (err: any) {
      setError(err.message || "Failed to create workspace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F0] text-[#14121B]">
      <MarketingNavbar />
      <main className="flex-1 poster-grid-bg flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <Link href="/" className="inline-flex justify-center">
            <BrandLogo />
          </Link>
          <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight text-[#14121B]">
            Create your free AI SDR workspace
          </h1>
          <p className="mt-2 text-sm font-medium text-[#4D4A5E]">
            Already registered?{" "}
            <Link
              href={nextUrlParam ? `/login?url=${encodeURIComponent(nextUrlParam)}` : "/login"}
              className="font-bold text-[#4B2BFF] hover:text-[#D8310E] underline decoration-2 underline-offset-2"
            >
              Sign in
            </Link>
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md space-y-5">
          <div className="relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[#4B2BFF]" />
            <div className="pt-1">
              <ApiStatusBanner />
              {nextUrlParam && (
                <div className="mb-5 rounded-xl border-2 border-[#14121B] bg-[#EDE9FF] px-3.5 py-2.5 text-xs font-medium text-[#14121B]">
                  Website queued for ICP analysis:{" "}
                  <span className="font-mono font-bold text-[#371AD6]">{nextUrlParam}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="fullName" className="block text-sm font-bold text-[#14121B]">
                    Full Name
                  </label>
                  <Input
                    id="fullName"
                    type="text"
                    required
                    placeholder="Alex Rivera"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="workspaceName" className="block text-sm font-bold text-[#14121B]">
                    Workspace / Company Name
                  </label>
                  <Input
                    id="workspaceName"
                    type="text"
                    placeholder="Acme Cloud"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-sm font-bold text-[#14121B]">
                    Work Email
                  </label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="alex@acmecloud.io"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-sm font-bold text-[#14121B]">
                    Password (8+ characters)
                  </label>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {error && (
                  <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-3.5 py-2.5 text-xs font-bold text-[#9F1239]">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Provisioning workspace...
                    </>
                  ) : (
                    <>
                      Start Free
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-6 space-y-2 border-t-2 border-[#14121B]/10 pt-4 text-xs font-medium text-[#4D4A5E]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#055C42] shrink-0" strokeWidth={2} />
                  <span>Free Starter tier includes 2 subdomain inboxes &amp; AI ICP engine.</span>
                </div>
                <p className="text-[11px] text-[#635F75]">
                  By creating a workspace you agree to our{" "}
                  <Link href="/terms" className="font-bold text-[#14121B] underline">
                    Terms
                  </Link>
                  ,{" "}
                  <Link href="/privacy" className="font-bold text-[#14121B] underline">
                    Privacy Policy
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/anti-spam" className="font-bold text-[#14121B] underline">
                    Anti-Spam Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/guides/create-account"
            className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF] px-4 py-3 text-xs font-bold text-[#14121B] shadow-[4px_4px_0px_#14121B] hover:bg-[#FFD22B] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#4B2BFF]" />
              First time here? Read the Create Account &amp; Setup Guide
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen poster-grid-bg" />}>
      <SignupForm />
    </Suspense>
  );
}
