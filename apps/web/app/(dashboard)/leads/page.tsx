"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

export default function LeadsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [verFilter, setVerFilter] = useState("");

  // Discovery & CSV states
  const [seedDomains, setSeedDomains] = useState("");
  const [discoverLimit, setDiscoverLimit] = useState(15);
  const [discovering, setDiscovering] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [groupByAccount, setGroupByAccount] = useState(false);
  const [selectedLead, setSelectedLead] = useState<any | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  function handleDownloadSampleCsv() {
    const csvContent = [
      "email,first_name,last_name,job_title,company_name,company_website",
      "maya@latticeflow.io,Maya,Patel,VP of Sales,LatticeFlow,https://latticeflow.io",
      "david@metricgrid.co,David,Kim,Head of Growth,MetricGrid,https://metricgrid.co",
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "signalsdr_sample_leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const fetchLeads = useCallback(async (campId: string, q: string, ver: string) => {
    const params = new URLSearchParams();
    if (campId) params.set("campaign_id", campId);
    if (q) params.set("search", q);
    if (ver) params.set("verification_status", ver);
    const data = await apiRequest<{ leads: any[] }>(`/api/v1/leads?${params.toString()}`);
    setLeads(data.leads || []);
  }, []);

  useEffect(() => {
    apiRequest<{ campaigns: any[] }>("/api/v1/campaigns")
      .then((res) => {
        const list = res.campaigns || [];
        setCampaigns(list);
        const firstId = list[0]?.id || "";
        setSelectedCampaignId(firstId);
        return fetchLeads(firstId, "", "");
      })
      .finally(() => setLoading(false));
  }, [fetchLeads]);

  async function handleDiscover() {
    if (!selectedCampaignId) {
      setError("Create or select a campaign first.");
      return;
    }
    setDiscovering(true);
    setError("");
    setFeedback("");
    try {
      const seeds = seedDomains
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiRequest<any>(
        `/api/v1/campaigns/${selectedCampaignId}/leads/discover`,
        {
          method: "POST",
          body: JSON.stringify({ seed_domains: seeds, limit: discoverLimit }),
          preferDirect: true,
        }
      );
      setFeedback(
        `Discovered ${res.discovered} prospects (${(res.sources_used || []).join(", ") || "web"}): ${res.inserted} inserted, ${res.invalid_flagged} invalid filtered.` +
          (res.audience_notice ? ` Note: ${res.audience_notice}` : "")
      );
      await fetchLeads(selectedCampaignId, search, verFilter);
    } catch (err: any) {
      setError(err.message || "Lead discovery failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCampaignId || !csvFile) {
      setError("Select a campaign and choose a CSV file.");
      return;
    }
    setImporting(true);
    setError("");
    setFeedback("");
    try {
      const form = new FormData();
      form.append("file", csvFile);
      form.append("verify_now", "true");
      const res = await apiRequest<any>(
        `/api/v1/campaigns/${selectedCampaignId}/leads/import-csv`,
        {
          method: "POST",
          body: form,
          isFormData: true,
          preferDirect: true,
        }
      );
      setFeedback(
        `CSV imported: ${res.inserted} new leads (${res.verification_summary.valid} VALID, ${res.verification_summary.catch_all} CATCH_ALL, ${res.verification_summary.invalid} INVALID, ${res.skipped_suppressed} suppressed).`
      );
      setCsvFile(null);
      await fetchLeads(selectedCampaignId, search, verFilter);
    } catch (err: any) {
      setError(err.message || "CSV import failed.");
    } finally {
      setImporting(false);
    }
  }

  async function handleReverify() {
    if (!selectedCampaignId) return;
    setVerifying(true);
    setError("");
    try {
      const res = await apiRequest<{ verified: number }>(
        `/api/v1/campaigns/${selectedCampaignId}/leads/verify`,
        { method: "POST", preferDirect: true }
      );
      setFeedback(`Verified ${res.verified} lead email addresses via MX/SMTP checks.`);
      await fetchLeads(selectedCampaignId, search, verFilter);
    } catch (err: any) {
      setError(err.message || "Verification failed.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleSuppress(leadId: string) {
    try {
      await apiRequest(`/api/v1/leads/${leadId}/suppress`, { method: "POST" });
      await fetchLeads(selectedCampaignId, search, verFilter);
    } catch (err: any) {
      setError(err.message || "Failed to suppress lead.");
    }
  }

  function handleExportLeadsCsv() {
    if (leads.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = "email,first_name,last_name,job_title,company_name,company_website,verification_status,sequence_status,signals,match_reason";
    const rows = leads.map((l) =>
      [
        l.email,
        l.first_name,
        l.last_name,
        l.job_title,
        l.company_name,
        l.company_website,
        l.verification_status,
        l.sequence_status,
        l.enrichment_data?.signals_summary || (l.enrichment_data?.tech_stack || []).join("; "),
        l.enrichment_data?.match_reason || "",
      ]
        .map(esc)
        .join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "signalsdr_verified_leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function verBadge(status: string) {
    if (status === "VALID") return <Badge variant="emerald">VALID</Badge>;
    if (status === "CATCH_ALL") return <Badge variant="amber">CATCH_ALL</Badge>;
    if (status === "INVALID") return <Badge variant="rose">INVALID</Badge>;
    return <Badge variant="slate">PENDING</Badge>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
            Lead Discovery &amp; MX/SMTP Verification
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Module 3 — Auto-discover leads from your locked ICP or upload CSV lists with built-in MX &amp; SMTP verification.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Campaign filter"
            value={selectedCampaignId}
            onChange={(e) => {
              setSelectedCampaignId(e.target.value);
              fetchLeads(e.target.value, search, verFilter);
            }}
            className="h-10 rounded-xl border-2 border-[#14121B] bg-white px-3 text-sm font-semibold text-[#14121B] shadow-[2px_2px_0px_#14121B]"
          >
            <option value="">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {campaigns.length === 0 && !loading && (
        <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-5 shadow-[4px_4px_0px_#14121B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm font-bold text-[#14121B]">
            Create a campaign from a locked ICP Blueprint before discovering or importing leads.
          </p>
          <Button size="sm" asChild>
            <Link href="/onboarding">Go to ICP Onboarding</Link>
          </Button>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border-2 border-[#14121B] bg-[#E2FCEF] px-4 py-3 text-sm font-bold text-[#055C42] shadow-[3px_3px_0px_#14121B] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#055C42] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-4 py-3 text-sm font-bold text-[#9F1239]">
          {error}
        </div>
      )}

      {/* Dual Action Cards: Auto-Discover + CSV Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
                <Sparkles className="h-4 w-4" strokeWidth={2} />
              </span>
              Hybrid ICP Lead Discovery
            </CardTitle>
            <CardDescription>
              Translates your locked ICP into queries across Apollo/Hunter (if configured) and open-source web discovery + micro-enrichment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">
                  Optional Seed Company Domains
                </label>
                <Input
                  placeholder="acme.io, linear.app, resend.com"
                  value={seedDomains}
                  onChange={(e) => setSeedDomains(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Max Leads</label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={discoverLimit}
                  onChange={(e) => setDiscoverLimit(Number(e.target.value) || 15)}
                />
              </div>
            </div>
            <Button onClick={handleDiscover} disabled={discovering || !selectedCampaignId}>
              {discovering ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Discovering &amp; Verifying...
                </>
              ) : (
                <>
                  Discover &amp; Verify Leads
                  <Sparkles className="h-4 w-4" />
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#EDE9FF] p-1.5 text-[#371AD6]">
                <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
              </span>
              Bulk CSV Upload &amp; Auto-Map
            </CardTitle>
            <CardDescription>
              Deduplicates per campaign, checks Global Suppression List, and verifies MX/SMTP deliverability.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCsvImport} className="space-y-4">
              <label className="flex h-10 cursor-pointer items-center justify-between rounded-xl border-2 border-dashed border-[#14121B]/50 bg-[#FAF7F0] px-3.5 text-sm font-medium text-[#4D4A5E] hover:border-[#4B2BFF] hover:bg-[#EDE9FF]/50 transition-colors">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 text-[#4B2BFF] shrink-0" />
                  {csvFile ? csvFile.name : "Choose .csv file (email, first_name, company_name...)"}
                </span>
                <input
                  type="file"
                  accept=".csv"
                  className="sr-only"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="violet" disabled={importing || !csvFile || !selectedCampaignId}>
                  {importing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Importing &amp; Verifying...
                    </>
                  ) : (
                    "Upload & Verify CSV"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReverify}
                  disabled={verifying || !selectedCampaignId}
                >
                  {verifying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Re-Verify Batch
                </Button>
                <Button type="button" variant="ghost" onClick={handleDownloadSampleCsv}>
                  <Download className="h-4 w-4" />
                  Sample CSV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExportLeadsCsv}
                  disabled={leads.length === 0}
                >
                  <Download className="h-4 w-4" />
                  Export Leads CSV
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Leads Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <CardTitle>Prospects ({leads.length})</CardTitle>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#635F75]" />
                <Input
                  placeholder="Search email or company..."
                  className="pl-9 w-56"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    fetchLeads(selectedCampaignId, e.target.value, verFilter);
                  }}
                />
              </div>
              <select
                aria-label="Filter verification status"
                value={verFilter}
                onChange={(e) => {
                  setVerFilter(e.target.value);
                  fetchLeads(selectedCampaignId, search, e.target.value);
                }}
                className="h-10 rounded-xl border-2 border-[#14121B]/80 bg-white px-3 text-sm font-semibold text-[#14121B]"
              >
                <option value="">All Statuses</option>
                <option value="VALID">VALID</option>
                <option value="CATCH_ALL">CATCH_ALL</option>
                <option value="INVALID">INVALID</option>
                <option value="PENDING">PENDING</option>
              </select>
              <Button
                type="button"
                size="sm"
                variant={groupByAccount ? "default" : "outline"}
                onClick={() => setGroupByAccount((prev) => !prev)}
              >
                <Building2 className="h-3.5 w-3.5" />
                {groupByAccount ? "Flat List" : "Account Committee View"}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {groupByAccount ? (
            <div className="p-6 space-y-4">
              {leads.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-[#14121B]/25 bg-[#FAF7F0] p-8 text-center text-sm font-medium text-[#4D4A5E]">
                  No leads yet. Run Hybrid ICP Discovery or import a CSV above.
                </div>
              ) : (
                Object.entries(
                  leads.reduce((acc: Record<string, any[]>, item: any) => {
                    const dom = (item.email || "").split("@")[1] || "";
                    const key = (item.company_name || dom || "Independent").trim();
                    if (!acc[key]) acc[key] = [];
                    acc[key].push(item);
                    return acc;
                  }, {})
                )
                  .sort(
                    (a, b) =>
                      Math.max(...b[1].map((x) => Number(x.icp_fit_score || 0))) -
                      Math.max(...a[1].map((x) => Number(x.icp_fit_score || 0)))
                  )
                  .map(([company, members]) => {
                    const topFit = Math.max(...members.map((x) => Number(x.icp_fit_score || 0)));
                    const evidenceCount = (members[0]?.evidence_ledger || []).length;
                    return (
                      <div
                        key={company}
                        className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 shadow-[4px_4px_0px_#14121B] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Building2 className="h-4 w-4 text-[#4B2BFF]" />
                            <span className="font-display text-sm font-extrabold text-[#14121B]">
                              {company}
                            </span>
                            <Badge variant={topFit >= 75 ? "emerald" : topFit >= 55 ? "cobalt" : "slate"}>
                              ICP Fit {topFit}/100
                            </Badge>
                            <Badge variant="amber">
                              {members.length} {members.length === 1 ? "contact" : "buying committee contacts"}
                            </Badge>
                            {evidenceCount > 0 && (
                              <Badge variant="violet">{evidenceCount} cited signals</Badge>
                            )}
                          </div>
                          {members[0]?.lead_timezone && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#4D4A5E]">
                              <Clock className="h-3 w-3" />
                              {members[0].lead_timezone}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {members.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSelectedLead(m)}
                              className="flex items-center justify-between rounded-xl border-2 border-[#14121B]/15 bg-white px-3 py-2 text-left hover:border-[#14121B] hover:bg-[#FFF7D6]/40 cursor-pointer transition-colors"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="text-xs font-bold text-[#14121B] truncate">
                                  {m.first_name || m.last_name
                                    ? `${m.first_name} ${m.last_name}`.trim()
                                    : m.email}{" "}
                                  <span className="font-normal text-[#4D4A5E]">
                                    {m.job_title ? `· ${m.job_title}` : ""}
                                  </span>
                                </p>
                                <p className="font-mono text-[11px] text-[#635F75] truncate">{m.email}</p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {verBadge(m.verification_status)}
                                <span className="font-mono text-[11px] font-bold text-[#4D4A5E]">
                                  {m.verification_confidence ?? 50}%
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y-2 border-[#14121B]/15 bg-[#FAF7F0] text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                <tr>
                  <th className="px-6 py-3">Prospect</th>
                  <th className="px-6 py-3">Company &amp; Role</th>
                  <th className="px-6 py-3">Email Verify</th>
                  <th className="px-6 py-3">Sequence</th>
                  <th className="px-6 py-3">Assigned Inbox</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14121B]/10">
                {leads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-sm font-medium text-[#4D4A5E]">
                      No leads yet. Run Hybrid ICP Discovery or import a CSV above.
                    </td>
                  </tr>
                ) : (
                  leads.map((l) => (
                    <tr
                      key={l.id}
                      onClick={() => setSelectedLead(l)}
                      className="hover:bg-[#FFF7D6]/45 cursor-pointer transition-colors"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-bold text-[#14121B]">
                          {l.first_name || l.last_name
                            ? `${l.first_name} ${l.last_name}`.trim()
                            : "—"}
                        </p>
                        <p className="font-mono text-xs text-[#4D4A5E]">{l.email}</p>
                        {l.lead_timezone && (
                          <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#635F75]">
                            <Clock className="h-3 w-3" />
                            {l.lead_timezone}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-[#14121B]">{l.company_name || "—"}</p>
                          {typeof l.icp_fit_score === "number" && l.icp_fit_score > 0 && (
                            <Badge
                              variant={
                                l.icp_fit_score >= 75
                                  ? "emerald"
                                  : l.icp_fit_score >= 55
                                  ? "cobalt"
                                  : "slate"
                              }
                            >
                              Fit {l.icp_fit_score}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[#4D4A5E]">{l.job_title || "—"}</p>
                        {l.enrichment_data?.match_reason && (
                          <p
                            className="mt-0.5 max-w-[240px] truncate text-[11px] font-bold text-[#4B2BFF]"
                            title={l.enrichment_data.match_reason}
                          >
                            Fit: {l.enrichment_data.match_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            {verBadge(l.verification_status)}
                            <span className="font-mono text-[11px] font-bold text-[#14121B]">
                              {l.verification_confidence ?? 50}%
                            </span>
                          </div>
                          {l.verification_signals?.mx_provider && (
                            <p className="font-mono text-[10px] text-[#4B2BFF]">
                              MX: {l.verification_signals.mx_provider}
                            </p>
                          )}
                          {l.enrichment_data?.verification_reason && (
                            <p className="max-w-[200px] truncate text-[11px] text-[#635F75]">
                              {l.enrichment_data.verification_reason}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <Badge
                          variant={
                            l.sequence_status === "REPLIED"
                              ? "emerald"
                              : l.sequence_status === "BOUNCED" || l.sequence_status === "UNSUBSCRIBED"
                              ? "rose"
                              : "slate"
                          }
                        >
                          {l.sequence_status}
                        </Badge>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-[#4D4A5E]">
                        {l.assigned_inbox_email || "Round-Robin"}
                      </td>
                      <td className="px-6 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleSuppress(l.id)}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#14121B]/25 bg-white px-2.5 py-1 text-xs font-bold text-[#4D4A5E] hover:bg-[#FFF0F3] hover:text-[#BE123C] hover:border-[#BE123C] cursor-pointer transition-colors"
                          title="Add to Global Suppression List"
                        >
                          <Ban className="h-3 w-3" />
                          Suppress
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Prospect Micro-Enrichment Modal */}
      <AnimatePresence>
        {selectedLead && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14121B]/70 p-4 backdrop-blur-xs"
            onClick={() => setSelectedLead(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-3xl border-2 border-[#14121B] bg-white p-6 shadow-[8px_8px_0px_#14121B] space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#14121B]">
                    {selectedLead.first_name || selectedLead.last_name
                      ? `${selectedLead.first_name} ${selectedLead.last_name}`.trim()
                      : selectedLead.email}
                  </h3>
                  <p className="font-mono text-xs text-[#4D4A5E]">{selectedLead.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLead(null)}
                  className="rounded-lg border-2 border-[#14121B] bg-[#FAF7F0] p-1.5 text-[#14121B] hover:bg-[#FFD22B] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-3.5 text-xs">
                <div>
                  <span className="text-[#635F75] font-semibold">Company &amp; ICP Fit</span>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <p className="font-bold text-[#14121B]">{selectedLead.company_name || "—"}</p>
                    {typeof selectedLead.icp_fit_score === "number" && (
                      <Badge variant={selectedLead.icp_fit_score >= 75 ? "emerald" : "cobalt"}>
                        ICP {selectedLead.icp_fit_score}/100
                      </Badge>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[#635F75] font-semibold">Title &amp; Department</span>
                  <p className="font-bold text-[#14121B]">
                    {selectedLead.job_title || "—"}
                    {selectedLead.verification_signals?.role_department
                      ? ` (${selectedLead.verification_signals.role_department})`
                      : ""}
                  </p>
                </div>
                <div>
                  <span className="text-[#635F75] font-semibold">Verification Confidence</span>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    {verBadge(selectedLead.verification_status)}
                    <span className="font-mono font-bold text-[#14121B]">
                      {selectedLead.verification_confidence ?? 50}%
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[#635F75] font-semibold">Timezone &amp; Source</span>
                  <p className="font-mono font-semibold text-[#14121B]">
                    {selectedLead.lead_timezone || "UTC"} &middot; {selectedLead.enrichment_data?.source || "—"}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {selectedLead.enrichment_data?.match_reason && (
                  <div className="space-y-1">
                    <span className="font-bold uppercase tracking-wider text-[#4B2BFF]">
                      Problem &rarr; Solution AI Fit
                    </span>
                    <p className="rounded-xl border-2 border-[#14121B]/15 bg-[#EDE9FF] p-3 leading-relaxed font-medium text-[#14121B]">
                      {selectedLead.enrichment_data.match_reason}
                    </p>
                  </div>
                )}
                {selectedLead.enrichment_data?.signals_summary && (
                  <div className="space-y-1">
                    <span className="font-bold uppercase tracking-wider text-[#055C42]">
                      Buying Signals &amp; Tech Stack
                    </span>
                    <p className="rounded-xl border-2 border-[#14121B]/15 bg-[#E2FCEF] p-2.5 font-medium text-[#055C42]">
                      {selectedLead.enrichment_data.signals_summary}
                    </p>
                  </div>
                )}

                {Array.isArray(selectedLead.evidence_ledger) && selectedLead.evidence_ledger.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#14121B]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#055C42]" />
                      Cited Evidence Ledger (Zero-Hallucination Grounding)
                    </span>
                    <div className="space-y-1.5">
                      {selectedLead.evidence_ledger.map((ev: any, idx: number) => (
                        <div
                          key={idx}
                          className="rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="cobalt">{ev.category || "signal"}</Badge>
                              {ev.confidence && <Badge variant="emerald">{ev.confidence}</Badge>}
                            </div>
                            <p className="font-medium text-[#14121B] leading-snug">{ev.claim}</p>
                          </div>
                          {ev.source_url && (
                            <a
                              href={ev.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#14121B]/25 bg-white px-2 py-1 font-mono text-[10px] font-bold text-[#4B2BFF] hover:bg-[#FFF7D6]"
                            >
                              Cite
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <span className="block font-bold uppercase tracking-wider text-[#635F75]">
                  Micro-Enrichment Context
                </span>
                <p className="rounded-xl border-2 border-[#14121B]/15 bg-white p-3 leading-relaxed text-[#4D4A5E]">
                  {selectedLead.enrichment_data?.company_summary ||
                    selectedLead.enrichment_data?.meta_description ||
                    selectedLead.enrichment_data?.headline ||
                    "No website micro-enrichment captured yet."}
                </p>
                {selectedLead.enrichment_data?.verification_reason && (
                  <p className="text-[11px] text-[#635F75]">
                    MX/SMTP Check: {selectedLead.enrichment_data.verification_reason}
                  </p>
                )}
                {selectedLead.company_website && (
                  <a
                    href={selectedLead.company_website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-[#4B2BFF] hover:text-[#D8310E] hover:underline"
                  >
                    Open {selectedLead.company_website}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
