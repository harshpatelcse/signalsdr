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

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrlParam = searchParams.get("url");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResetNotice("");
    try {
      if (forgotMode) {
        const res = await apiRequest<{ message: string }>("/api/v1/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setResetNotice(res.message);
        return;
      }
      const res = await apiRequest<{ access_token: string }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.access_token);
      if (nextUrlParam) {
        router.push(`/onboarding?url=${encodeURIComponent(nextUrlParam)}`);
      } else {
        router.push("/dashboard");
      }
    } catch (err: any) {
      setError(err.message || "Failed to sign in.");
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
            Sign in to your AI SDR workspace
          </h1>
          <p className="mt-2 text-sm font-medium text-[#4D4A5E]">
            Don&apos;t have an account?{" "}
            <Link
              href={nextUrlParam ? `/signup?url=${encodeURIComponent(nextUrlParam)}` : "/signup"}
              className="font-bold text-[#4B2BFF] hover:text-[#D8310E] underline decoration-2 underline-offset-2"
            >
              Start free
            </Link>
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md space-y-5">
          <div className="relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[#FF4D24]" />
            <div className="pt-1">
              <ApiStatusBanner />
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-sm font-bold text-[#14121B]">
                    Work Email
                  </label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="alex@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {!forgotMode && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="password" className="block text-sm font-bold text-[#14121B]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setError("");
                          setResetNotice("");
                        }}
                        className="text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}

                {resetNotice && (
                  <div className="rounded-xl border-2 border-[#14121B] bg-[#E2FCEF] px-3.5 py-2.5 text-xs font-bold text-[#055C42]">
                    {resetNotice}
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-3.5 py-2.5 text-xs font-bold text-[#9F1239]">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {forgotMode ? "Sending link..." : "Signing in..."}
                    </>
                  ) : (
                    <>
                      {forgotMode ? "Send Password Reset Link" : "Sign In"}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>

                {forgotMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError("");
                      setResetNotice("");
                    }}
                    className="w-full text-center text-xs font-bold text-[#4D4A5E] hover:text-[#14121B] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>

              <div className="mt-6 flex items-center gap-2 border-t-2 border-[#14121B]/10 pt-4 text-xs font-medium text-[#4D4A5E]">
                <ShieldCheck className="h-4 w-4 text-[#055C42] shrink-0" strokeWidth={2} />
                <span>Credentials &amp; BYOK keys are encrypted with AES-256-GCM.</span>
              </div>
            </div>
          </div>

          <Link
            href="/guides/sign-in"
            className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] px-4 py-3 text-xs font-bold text-[#14121B] shadow-[4px_4px_0px_#14121B] hover:bg-[#FFD22B] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#4B2BFF]" />
              Need help? Read the Sign-In &amp; Session Guide
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen poster-grid-bg" />}>
      <LoginForm />
    </Suspense>
  );
}
