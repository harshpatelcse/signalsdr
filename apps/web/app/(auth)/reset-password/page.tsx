"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("Reset token is missing from URL. Request a new password reset link.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password: newPassword }),
      });
      setDone(true);
    } catch (err: any) {
      setError(err.message || "Reset link invalid or expired.");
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
            Reset your password
          </h1>
          <p className="mt-2 text-sm font-medium text-[#4D4A5E]">
            Choose a fresh password for your SignalSDR workspace.
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="relative overflow-hidden rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
            <div className="absolute inset-x-0 top-0 h-2 bg-[#4B2BFF]" />
            <div className="pt-1">
              {done ? (
                <div className="space-y-4">
                  <div className="rounded-xl border-2 border-[#14121B] bg-[#E2FCEF] px-4 py-3 text-sm font-bold text-[#055C42] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Password updated cleanly. You can sign in now.</span>
                  </div>
                  <Link href="/login" className="block">
                    <Button className="w-full" size="lg">
                      Go to Sign In
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-1.5">
                    <label htmlFor="new-password" className="block text-sm font-bold text-[#14121B]">
                      New Password
                    </label>
                    <Input
                      id="new-password"
                      type="password"
                      required
                      minLength={8}
                      placeholder="At least 8 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="confirm-password" className="block text-sm font-bold text-[#14121B]">
                      Confirm New Password
                    </label>
                    <Input
                      id="confirm-password"
                      type="password"
                      required
                      minLength={8}
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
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
                        Resetting...
                      </>
                    ) : (
                      <>
                        <KeyRound className="h-4 w-4" />
                        Update Password
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0]" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
