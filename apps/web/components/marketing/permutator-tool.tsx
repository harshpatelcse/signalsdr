"use client";

import React, { useState } from "react";
import { CheckCircle2, Copy, Loader2, MailSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

export function PermutatorTool() {
  const [firstName, setFirstName] = useState("Maya");
  const [lastName, setLastName] = useState("Patel");
  const [domain, setDomain] = useState("resend.com");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState("");
  const [copiedEmail, setCopiedEmail] = useState("");

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/api/v1/tools/permutator", {
        method: "POST",
        body: JSON.stringify({ first_name: firstName, last_name: lastName, domain, verify_top: true }),
      });
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to generate permutations.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B] space-y-6">
          <Badge variant="emerald">
            <MailSearch className="h-3 w-3" />
            CORPORATE EMAIL PERMUTATOR + LIVE MX &amp; PORT-443 PROOF
          </Badge>

          <form onSubmit={handleRun} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#14121B]">First Name</label>
              <Input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#14121B]">Last Name</label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#14121B]">Company Domain</label>
              <Input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="resend.com" />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Permute & Verify"}
            </Button>
          </form>

          {error && (
            <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] p-3 text-xs font-bold text-[#9F1239]">
              {error}
            </div>
          )}

          {data && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 text-xs">
                <span className="font-bold text-[#14121B]">Domain: {data.domain}</span>
                <Badge variant="cobalt">MX Provider: {data.mx_provider}</Badge>
                {data.has_secure_gateway && <Badge variant="amber">Gateway: {data.gateway}</Badge>}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(data.permutations || []).map((p: any) => (
                  <div
                    key={p.email}
                    className="flex items-center justify-between rounded-2xl border-2 border-[#14121B] bg-white p-3.5 text-xs shadow-[3px_3px_0px_#14121B]"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-mono font-bold text-[#14121B]">{p.email}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={p.confidence >= 85 ? "emerald" : p.confidence > 0 ? "cobalt" : "rose"}>
                          {p.confidence}% conf
                        </Badge>
                        {p.signals?.gravatar && <Badge variant="amber">Gravatar Hit</Badge>}
                        {p.signals?.openpgp && <Badge variant="violet">OpenPGP Hit</Badge>}
                        {p.signals?.github_public && <Badge variant="emerald">GitHub Public</Badge>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(p.email);
                        setCopiedEmail(p.email);
                      }}
                      className="rounded-lg border-2 border-[#14121B] bg-[#FAF7F0] p-2 hover:bg-[#FFD22B] cursor-pointer"
                      aria-label={`Copy ${p.email}`}
                    >
                      {copiedEmail === p.email ? <CheckCircle2 className="h-3.5 w-3.5 text-[#055C42]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
