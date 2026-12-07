"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ApiStatusBanner } from "@/components/api-status-banner";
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
    <div className="min-h-screen poster-grid-bg flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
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

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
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

            <div className="mt-6 flex items-center gap-2 border-t-2 border-[#14121B]/10 pt-4 text-xs font-medium text-[#4D4A5E]">
              <ShieldCheck className="h-4 w-4 text-[#055C42] shrink-0" strokeWidth={2} />
              <span>Free Starter tier includes 2 subdomain inboxes &amp; AI ICP engine.</span>
            </div>
          </div>
        </div>
      </div>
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
