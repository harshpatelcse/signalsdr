"use client";

import React, { useState } from "react";
import { ExternalLink, Loader2, Radar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

export function SignalRadarTool() {
  const [domainOrUrl, setDomainOrUrl] = useState("stripe.com");
  const [companyName, setCompanyName] = useState("Stripe");
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<any | null>(null);
  const [error, setError] = useState("");

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/v1/tools/signal-radar", {
        method: "POST",
        body: JSON.stringify({ domain_or_url: domainOrUrl, company_name: companyName }),
      });
      setRes(data);
    } catch (err: any) {
      setError(err.message || "Signal scan failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B] space-y-6">
          <Badge variant="vermilion">
            <Radar className="h-3 w-3" />
            ZERO-KEY BUYING SIGNAL RADAR (GREENHOUSE · ASHBY · RDAP · CRT.SH · AEO)
          </Badge>

          <form onSubmit={handleScan} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold text-[#14121B]">Target Company Domain or URL</label>
              <Input
                required
                value={domainOrUrl}
                onChange={(e) => setDomainOrUrl(e.target.value)}
                placeholder="linear.app"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#14121B]">Company Name (Optional)</label>
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Linear"
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Run Signal Radar"}
            </Button>
          </form>

          {error && (
            <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] p-3 text-xs font-bold text-[#9F1239]">
              {error}
            </div>
          )}

          {res && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-4 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#4D4A5E]">AEO Readiness Grade</span>
                  <p className="font-display text-2xl font-extrabold text-[#14121B]">
                    {res.radar?.aeo?.aeo_grade || "—"} ({res.radar?.aeo?.aeo_score ?? 0}/100)
                  </p>
                  <p className="text-xs text-[#4D4A5E]">{res.radar?.aeo?.outreach_hook}</p>
                </div>

                <div className="rounded-2xl border-2 border-[#14121B] bg-[#E2FCEF] p-4 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#055C42]">Live ATS Hiring</span>
                  <p className="font-display text-2xl font-extrabold text-[#14121B]">
                    {res.radar?.ats?.total_jobs || 0} Open Roles
                  </p>
                  <p className="text-xs text-[#055C42]">
                    {res.radar?.ats?.ats_provider
                      ? `${res.radar.ats.ats_provider}: ${(res.radar.ats.notable_roles || []).slice(0, 2).join(", ")}`
                      : "No public Greenhouse/Ashby/Lever slug matched"}
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF] p-4 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#371AD6]">DNS &amp; Tech Stack</span>
                  <p className="font-display text-2xl font-extrabold text-[#14121B]">
                    DNS {res.dns?.dns_score ?? 0}/100
                  </p>
                  <p className="text-xs text-[#371AD6] truncate">
                    {(res.site?.tech_stack || []).join(", ") || "Static / minimal script footprint"}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#14121B]">
                  Verified Evidence Ledger ({(res.radar?.evidence_ledger || []).length} Citations)
                </h3>
                <div className="space-y-2">
                  {(res.radar?.evidence_ledger || []).map((ev: any, i: number) => (
                    <div
                      key={i}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-3.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant="amber">{ev.category}</Badge>
                          <Badge variant="emerald">{ev.confidence}</Badge>
                        </div>
                        <p className="font-bold text-[#14121B] mt-1">{ev.claim}</p>
                      </div>
                      {ev.source_url && (
                        <a
                          href={ev.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#4B2BFF] hover:underline shrink-0"
                        >
                          Source
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
