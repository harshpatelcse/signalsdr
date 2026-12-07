"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Ban,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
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
        }
      );
      setFeedback(
        `Discovered ${res.discovered} prospects (${(res.sources_used || []).join(", ") || "web"}): ${res.inserted} inserted, ${res.invalid_flagged} invalid filtered.`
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
        { method: "POST" }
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
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Lead Discovery &amp; MX/SMTP Verification
          </h1>
          <p className="mt-1 text-sm text-slate-600">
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
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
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
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-amber-900">
            Create a campaign from a locked ICP Blueprint before discovering or importing leads.
          </p>
          <Button size="sm" asChild>
            <Link href="/onboarding">Go to ICP Onboarding</Link>
          </Button>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Dual Action Cards: Auto-Discover + CSV Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" strokeWidth={1.6} />
              Hybrid ICP Lead Discovery
            </CardTitle>
            <CardDescription>
              Translates your locked ICP into queries across Apollo/Hunter (if configured) and open-source web discovery + micro-enrichment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Optional Seed Company Domains
                </label>
                <Input
                  placeholder="acme.io, linear.app, resend.com"
                  value={seedDomains}
                  onChange={(e) => setSeedDomains(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Max Leads</label>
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
              <FileSpreadsheet className="h-4 w-4 text-blue-600" strokeWidth={1.6} />
              Bulk CSV Upload &amp; Auto-Map
            </CardTitle>
            <CardDescription>
              Deduplicates per campaign, checks Global Suppression List, and verifies MX/SMTP deliverability.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCsvImport} className="space-y-4">
              <label className="flex h-10 cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-600 hover:border-blue-500">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 text-blue-600 shrink-0" />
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
                <Button type="submit" disabled={importing || !csvFile || !selectedCampaignId}>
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
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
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
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                <option value="">All Statuses</option>
                <option value="VALID">VALID</option>
                <option value="CATCH_ALL">CATCH_ALL</option>
                <option value="INVALID">INVALID</option>
                <option value="PENDING">PENDING</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3">Prospect</th>
                  <th className="px-6 py-3">Company &amp; Role</th>
                  <th className="px-6 py-3">Email Verify</th>
                  <th className="px-6 py-3">Sequence</th>
                  <th className="px-6 py-3">Assigned Inbox</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                      No leads yet. Run Hybrid ICP Discovery or import a CSV above.
                    </td>
                  </tr>
                ) : (
                  leads.map((l) => (
                    <tr
                      key={l.id}
                      onClick={() => setSelectedLead(l)}
                      className="hover:bg-slate-50/70 cursor-pointer"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">
                          {l.first_name || l.last_name
                            ? `${l.first_name} ${l.last_name}`.trim()
                            : "—"}
                        </p>
                        <p className="font-mono text-xs text-slate-600">{l.email}</p>
                      </td>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-800">{l.company_name || "—"}</p>
                        <p className="text-xs text-slate-500">{l.job_title || "—"}</p>
                        {l.enrichment_data?.match_reason && (
                          <p
                            className="mt-0.5 max-w-[240px] truncate text-[11px] font-medium text-blue-600"
                            title={l.enrichment_data.match_reason}
                          >
                            Fit: {l.enrichment_data.match_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="space-y-1">
                          {verBadge(l.verification_status)}
                          {l.enrichment_data?.verification_reason && (
                            <p className="max-w-[200px] truncate text-[11px] text-slate-400">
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
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                        {l.assigned_inbox_email || "Round-Robin"}
                      </td>
                      <td className="px-6 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleSuppress(l.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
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
        </CardContent>
      </Card>

      {/* Prospect Micro-Enrichment Modal */}
      {selectedLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedLead(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {selectedLead.first_name || selectedLead.last_name
                    ? `${selectedLead.first_name} ${selectedLead.last_name}`.trim()
                    : selectedLead.email}
                </h3>
                <p className="font-mono text-xs text-slate-500">{selectedLead.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div>
                <span className="text-slate-400">Company</span>
                <p className="font-semibold text-slate-900">{selectedLead.company_name || "—"}</p>
              </div>
              <div>
                <span className="text-slate-400">Title</span>
                <p className="font-semibold text-slate-900">{selectedLead.job_title || "—"}</p>
              </div>
              <div>
                <span className="text-slate-400">Verification</span>
                <p className="mt-0.5">{verBadge(selectedLead.verification_status)}</p>
              </div>
              <div>
                <span className="text-slate-400">Source</span>
                <p className="font-mono text-slate-700">{selectedLead.enrichment_data?.source || "—"}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {selectedLead.enrichment_data?.match_reason && (
                <div className="space-y-1">
                  <span className="font-semibold uppercase tracking-wider text-blue-600">
                    Problem &rarr; Solution AI Fit
                  </span>
                  <p className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 leading-relaxed text-slate-800">
                    {selectedLead.enrichment_data.match_reason}
                  </p>
                </div>
              )}
              <span className="block font-semibold uppercase tracking-wider text-slate-400">
                Micro-Enrichment Context
              </span>
              <p className="rounded-xl border border-slate-200 bg-white p-3 leading-relaxed text-slate-700">
                {selectedLead.enrichment_data?.company_summary ||
                  selectedLead.enrichment_data?.meta_description ||
                  selectedLead.enrichment_data?.headline ||
                  "No website micro-enrichment captured yet."}
              </p>
              {selectedLead.enrichment_data?.verification_reason && (
                <p className="text-[11px] text-slate-500">
                  MX/SMTP Check: {selectedLead.enrichment_data.verification_reason}
                </p>
              )}
              {selectedLead.company_website && (
                <a
                  href={selectedLead.company_website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  Open {selectedLead.company_website}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
