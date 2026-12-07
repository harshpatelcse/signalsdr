"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  Inbox,
  Loader2,
  MailCheck,
  MessageSquareReply,
  Rocket,
  Send,
  Sparkles,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api";

type InputMode = "url" | "text" | "file";

interface AutoStep {
  id: string;
  label: string;
  status: "pending" | "running" | "done" | "error";
}

const INITIAL_AUTO_STEPS: AutoStep[] = [
  { id: "ingest", label: "Understand your business", status: "pending" },
  { id: "icp", label: "Lock ideal buyer profile", status: "pending" },
  { id: "leads", label: "Find & verify matching leads", status: "pending" },
  { id: "drafts", label: "Write personalized AI emails & follow-ups", status: "pending" },
  { id: "launch", label: "Schedule automated sending", status: "pending" },
];

export default function DashboardOverviewPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [inboxes, setInboxes] = useState<any[]>([]);
  const [replies, setReplies] = useState<any[]>([]);

  // 1-Click Autopilot form
  const [inputMode, setInputMode] = useState<InputMode>("url");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [pitchText, setPitchText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [targetDomains, setTargetDomains] = useState("");
  const [runningAutopilot, setRunningAutopilot] = useState(false);
  const [autoSteps, setAutoSteps] = useState<AutoStep[]>(INITIAL_AUTO_STEPS);
  const [autopilotResult, setAutopilotResult] = useState<any | null>(null);
  const [autopilotError, setAutopilotError] = useState("");

  async function refreshDashboard() {
    const [c, i, r] = await Promise.all([
      apiRequest<{ campaigns: any[] }>("/api/v1/campaigns").catch(() => ({ campaigns: [] })),
      apiRequest<{ inboxes: any[] }>("/api/v1/inboxes").catch(() => ({ inboxes: [] })),
      apiRequest<{ replies: any[] }>("/api/v1/replies").catch(() => ({ replies: [] })),
    ]);
    setCampaigns(c.campaigns || []);
    setInboxes(i.inboxes || []);
    setReplies(r.replies || []);
  }

  useEffect(() => {
    refreshDashboard().finally(() => setLoading(false));
  }, []);

  function updateStep(id: string, status: AutoStep["status"]) {
    setAutoSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  }

  async function handleRunAutopilot(e: React.FormEvent) {
    e.preventDefault();
    const hasInput =
      (inputMode === "url" && websiteUrl.trim()) ||
      (inputMode === "text" && pitchText.trim()) ||
      (inputMode === "file" && files.length > 0);
    if (!hasInput) {
      setAutopilotError("Enter a website URL, write a short description, or upload a document first.");
      return;
    }

    setRunningAutopilot(true);
    setAutopilotError("");
    setAutopilotResult(null);
    setAutoSteps(INITIAL_AUTO_STEPS.map((s) => ({ ...s, status: "pending" })));

    try {
      // 1. Ingest business context
      updateStep("ingest", "running");
      const form = new FormData();
      if (websiteUrl.trim()) form.append("urls", websiteUrl.trim());
      if (pitchText.trim()) form.append("raw_text", pitchText.trim());
      files.forEach((f) => form.append("files", f));
      const profile = await apiRequest<any>("/api/v1/context/ingest", {
        method: "POST",
        body: form,
        isFormData: true,
      });
      updateStep("ingest", "done");

      // 2. Auto-answer AI cross-questions using smart suggestions & lock ICP
      updateStep("icp", "running");
      const autoAnswers = (profile.cross_questions || []).map((q: any) => ({
        id: q.id,
        field: q.field,
        question: q.question,
        answer: q.suggested_answer || q.quick_chips?.[0] || "B2B SaaS decision makers",
      }));
      const lockedProfile = await apiRequest<any>(`/api/v1/context/${profile.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ answers: autoAnswers, lock_immediately: true }),
      });
      updateStep("icp", "done");

      // 3. Create campaign & run autopilot (leads + AI drafts + auto-launch if inbox active)
      updateStep("leads", "running");
      const rawName =
        lockedProfile.business_summary?.company_name && lockedProfile.business_summary.company_name !== "Unknown"
          ? lockedProfile.business_summary.company_name
          : websiteUrl.trim().replace(/^https?:\/\//, "").split("/")[0] || "AI Outbound";
      const createdCampaign = await apiRequest<any>("/api/v1/campaigns", {
        method: "POST",
        body: JSON.stringify({
          business_profile_id: lockedProfile.id,
          name: `${rawName} — Autopilot`,
        }),
      });

      const seeds = targetDomains
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      // Update draft/launch progress smoothly while backend executes
      const autoRes = await apiRequest<any>(`/api/v1/campaigns/${createdCampaign.id}/autopilot`, {
        method: "POST",
        body: JSON.stringify({
          seed_domains: seeds,
          lead_limit: 5,
          auto_launch: true,
        }),
      });
      updateStep("leads", "done");
      updateStep("drafts", "done");
      updateStep("launch", autoRes.needs_inbox ? "pending" : "done");

      setAutopilotResult({
        campaignId: createdCampaign.id,
        campaignName: createdCampaign.name,
        leadsInserted: autoRes.discovery?.inserted || 0,
        draftsCount: autoRes.drafts_generated || 0,
        launched: Boolean(autoRes.launch),
        sentNow: autoRes.queue_dispatch?.sent || 0,
        needsInbox: Boolean(autoRes.needs_inbox),
      });
      await refreshDashboard();
    } catch (err: any) {
      setAutopilotError(err.message || "Autopilot paused. Try again or use step-by-step mode.");
    } finally {
      setRunningAutopilot(false);
    }
  }

  const totalLeads = campaigns.reduce((acc, c) => acc + (c.summary_stats?.total_leads || 0), 0);
  const emailsSent = campaigns.reduce((acc, c) => acc + (c.summary_stats?.emails_sent || 0), 0);
  const totalReplies = replies.filter((r) => r.classification === "REPLY").length;

  return (
    <div className="space-y-8">
      {/* Simple Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            1-Click AI Outreach
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drop your website, description, or file — one click finds leads, writes custom AI emails, and schedules follow-ups.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/inboxes">
            <Inbox className="h-4 w-4" />
            {inboxes.length > 0 ? `${inboxes.length} Email Connected` : "Connect Email (Gmail / SMTP)"}
          </Link>
        </Button>
      </div>

      {/* Main 1-Button Autopilot Card */}
      <Card className="border-blue-200 bg-gradient-to-br from-white to-blue-50/40 shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Zap className="h-5 w-5 text-blue-600" />
                Start Campaign in One Click
              </CardTitle>
              <CardDescription>
                Choose how you want to explain your business, then click Auto-Build &amp; Run Everything.
              </CardDescription>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
              {[
                { id: "url" as const, label: "Website URL", icon: Globe },
                { id: "text" as const, label: "Describe", icon: FileText },
                { id: "file" as const, label: "Upload File", icon: Upload },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = inputMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInputMode(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <form onSubmit={handleRunAutopilot} className="space-y-4">
            {inputMode === "url" && (
              <Input
                placeholder="Enter your website URL (e.g. https://skillbun.tech)"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="h-12 bg-white text-base"
              />
            )}

            {inputMode === "text" && (
              <Textarea
                rows={3}
                placeholder="Explain your business in 2-3 sentences: what problem you solve, who you help, and what you offer..."
                value={pitchText}
                onChange={(e) => setPitchText(e.target.value)}
                className="bg-white text-sm"
              />
            )}

            {inputMode === "file" && (
              <label className="flex h-14 cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-white px-4 text-sm text-slate-600 hover:border-blue-500">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 text-blue-600 shrink-0" />
                  {files.length > 0
                    ? files.map((f) => f.name).join(", ")
                    : "Choose PDF, DOCX, TXT, or Markdown pitch deck..."}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md"
                  className="sr-only"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
              </label>
            )}

            <details className="text-xs text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-900">
                Optional: target specific company domains instead of auto-finding leads
              </summary>
              <div className="mt-2">
                <Input
                  placeholder="Optional domains comma-separated (e.g. skillbun.tech, stripe.com) — leave blank for AI auto-discovery"
                  value={targetDomains}
                  onChange={(e) => setTargetDomains(e.target.value)}
                  className="bg-white text-xs"
                />
              </div>
            </details>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <Button type="submit" size="lg" disabled={runningAutopilot} className="w-full sm:w-auto">
                {runningAutopilot ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Autopilot...
                  </>
                ) : (
                  <>
                    <Rocket className="h-4 w-4" />
                    Auto-Build &amp; Run Everything
                  </>
                )}
              </Button>

              <button
                type="button"
                onClick={() =>
                  router.push(
                    websiteUrl.trim()
                      ? `/onboarding?url=${encodeURIComponent(websiteUrl.trim())}`
                      : "/onboarding"
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Or let AI ask me questions step-by-step &rarr;
              </button>
            </div>
          </form>

          {(runningAutopilot || autopilotResult) && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                {autoSteps.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      s.status === "done"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : s.status === "running"
                        ? "border-blue-200 bg-blue-50 text-blue-800"
                        : "border-slate-100 bg-slate-50 text-slate-400"
                    }`}
                  >
                    {s.status === "done" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : s.status === "running" ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
                    ) : (
                      <div className="h-2 w-2 rounded-full bg-slate-300 shrink-0" />
                    )}
                    <span className="truncate font-medium">{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {autopilotError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {autopilotError}
            </div>
          )}

          {autopilotResult && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-sm text-emerald-900">
                <p className="font-semibold">
                  Ready! {autopilotResult.leadsInserted} verified leads found &amp; {autopilotResult.draftsCount} personalized AI emails written.
                </p>
                <p className="text-xs text-emerald-700 mt-0.5">
                  {autopilotResult.launched
                    ? `Campaign launched cleanly across connected inboxes (${autopilotResult.sentNow} sent immediately).`
                    : "Connect your Gmail or Subdomain inbox to start sending this sequence automatically."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {autopilotResult.needsInbox && (
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/inboxes">Connect Email Now</Link>
                  </Button>
                )}
                <Button size="sm" asChild className="bg-emerald-600 hover:bg-emerald-700">
                  <Link href={`/campaigns/${autopilotResult.campaignId}`}>
                    Open Emails &amp; Launch
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Clean 4-Metric Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Campaigns", value: campaigns.length, icon: Send },
          { label: "Leads", value: totalLeads, icon: Users },
          { label: "Emails Sent", value: emailsSent, icon: MailCheck },
          { label: "Replies", value: totalReplies, icon: MessageSquareReply },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                  <div className="mt-1 font-display text-2xl font-bold text-slate-900">
                    {loading ? "—" : kpi.value}
                  </div>
                </div>
                <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                  <Icon className="h-4 w-4" strokeWidth={1.6} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Bottom Quick-Access Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Your Campaigns</span>
              <Link href="/campaigns" className="text-xs font-semibold text-blue-600 hover:underline">
                View All
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No campaigns yet — run 1-Click Autopilot above to create your first campaign automatically.
              </p>
            ) : (
              <div className="space-y-2.5">
                {campaigns.slice(0, 4).map((c) => (
                  <Link
                    key={c.id}
                    href={`/campaigns/${c.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.summary_stats?.total_leads || 0} leads &middot; {c.summary_stats?.emails_sent || 0} sent
                      </p>
                    </div>
                    <Badge variant={c.status === "ACTIVE" ? "emerald" : "slate"}>{c.status}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Connected Sender Emails</span>
              <Link href="/inboxes" className="text-xs font-semibold text-blue-600 hover:underline">
                + Connect Email
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inboxes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center space-y-2">
                <p className="text-xs text-slate-600">
                  Connect Gmail (App Password), Zoho, Outlook, or custom subdomain mailboxes for automated sending.
                </p>
                <Button size="sm" asChild>
                  <Link href="/inboxes">Connect First Email</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {inboxes.slice(0, 4).map((box) => (
                  <div
                    key={box.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-slate-900">{box.email}</p>
                      <p className="text-xs text-slate-500">
                        Today: {box.sent_today} / {box.daily_limit}
                      </p>
                    </div>
                    <Badge variant={box.health_status === "ACTIVE" ? "emerald" : "amber"}>
                      {box.health_status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
