"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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
import { apiRequest, pollBackgroundJob } from "@/lib/api";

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
  const reduceMotion = useReducedMotion();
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

    let activeStepId: AutoStep["id"] = "ingest";
    try {
      // 1. Ingest business context
      activeStepId = "ingest";
      updateStep("ingest", "running");
      const form = new FormData();
      if (websiteUrl.trim()) form.append("urls", websiteUrl.trim());
      if (pitchText.trim()) form.append("raw_text", pitchText.trim());
      files.forEach((f) => form.append("files", f));
      const profile = await apiRequest<any>("/api/v1/context/ingest", {
        method: "POST",
        body: form,
        isFormData: true,
        preferDirect: true,
      });
      updateStep("ingest", "done");

      // 2. Auto-answer AI cross-questions using smart suggestions & lock ICP
      activeStepId = "icp";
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
        preferDirect: true,
      });
      updateStep("icp", "done");

      // 3. Create campaign & run autopilot (async background job with live stage polling)
      activeStepId = "leads";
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

      const autoStart = await apiRequest<any>(`/api/v1/campaigns/${createdCampaign.id}/autopilot`, {
        method: "POST",
        body: JSON.stringify({
          seed_domains: seeds,
          lead_limit: 5,
          auto_launch: true,
          async_mode: true,
        }),
        preferDirect: true,
      });

      const autoRes =
        autoStart?.mode === "async" && autoStart?.job_id
          ? await pollBackgroundJob<any>(autoStart.job_id, {
              onProgress: (job) => {
                const stage = job.result_meta?.stage;
                if (stage === "drafts") {
                  activeStepId = "drafts";
                  updateStep("leads", "done");
                  updateStep("drafts", "running");
                } else if (stage === "launch" || stage === "completed") {
                  activeStepId = "launch";
                  updateStep("leads", "done");
                  updateStep("drafts", "done");
                  updateStep("launch", "running");
                }
              },
            })
          : autoStart;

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
        audienceNotice: autoRes.audience_notice || autoRes.discovery?.audience_notice || "",
      });
      await refreshDashboard();
    } catch (err: any) {
      updateStep(activeStepId, "error");
      setAutopilotError(err.message || "Autopilot paused. Try again or use step-by-step mode.");
    } finally {
      setRunningAutopilot(false);
    }
  }

  const totalLeads = campaigns.reduce((acc, c) => acc + (c.summary_stats?.total_leads || 0), 0);
  const emailsSent = campaigns.reduce((acc, c) => acc + (c.summary_stats?.emails_sent || 0), 0);
  const totalReplies = replies.filter((r) => r.classification === "REPLY").length;

  const KPI_ITEMS = [
    {
      label: "Campaigns",
      value: campaigns.length,
      icon: Send,
      iconBg: "bg-[#FF4D24] text-[#14121B]",
      shadow: "shadow-[4px_4px_0px_#14121B]",
    },
    {
      label: "Leads",
      value: totalLeads,
      icon: Users,
      iconBg: "bg-[#4B2BFF] text-white",
      shadow: "shadow-[4px_4px_0px_#14121B]",
    },
    {
      label: "Emails Sent",
      value: emailsSent,
      icon: MailCheck,
      iconBg: "bg-[#FFD22B] text-[#14121B]",
      shadow: "shadow-[4px_4px_0px_#14121B]",
    },
    {
      label: "Replies",
      value: totalReplies,
      icon: MessageSquareReply,
      iconBg: "bg-[#14EB9B] text-[#14121B]",
      shadow: "shadow-[4px_4px_0px_#14121B]",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Poster Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
            1-Click AI Outreach
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Drop your website, description, or file — one click finds leads, writes custom AI emails, and schedules follow-ups.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/inboxes">
            <Inbox className="h-4 w-4 text-[#4B2BFF]" />
            {inboxes.length > 0 ? `${inboxes.length} Email Connected` : "Connect Email (Gmail / SMTP)"}
          </Link>
        </Button>
      </div>

      {/* Main 1-Button Autopilot Poster Card */}
      <Card className="overflow-hidden bg-[#FFFDF7] shadow-[7px_7px_0px_#4B2BFF]">
        <div className="h-2 w-full bg-gradient-to-r from-[#FF4D24] via-[#FFD22B] to-[#4B2BFF]" />
        <CardHeader className="bg-[#FFF7D6]/45 border-b-2 border-[#14121B]/10 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg sm:text-xl font-extrabold">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
                  <Zap className="h-4 w-4" strokeWidth={2.2} />
                </span>
                Start Campaign in One Click
              </CardTitle>
              <CardDescription className="mt-1">
                Choose how you want to explain your business, then click Auto-Build &amp; Run Everything.
              </CardDescription>
            </div>
            <div className="inline-flex rounded-xl border-2 border-[#14121B] bg-white p-1 shadow-[2px_2px_0px_#14121B]">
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
                    className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      active ? "text-[#FFD22B]" : "text-[#4D4A5E] hover:bg-[#FAF7F0] hover:text-[#14121B]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="autopilot-input-tab"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-lg bg-[#14121B]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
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
              <label className="flex h-14 cursor-pointer items-center justify-between rounded-xl border-2 border-dashed border-[#14121B]/50 bg-white px-4 text-sm font-medium text-[#4D4A5E] hover:border-[#4B2BFF] hover:bg-[#EDE9FF]/40 transition-colors">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 text-[#4B2BFF] shrink-0" />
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

            <details className="text-xs text-[#4D4A5E]">
              <summary className="cursor-pointer font-bold text-[#4D4A5E] hover:text-[#14121B]">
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
                className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] hover:underline cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Or let AI ask me questions step-by-step &rarr;
              </button>
            </div>
          </form>

          <AnimatePresence>
            {(runningAutopilot || autopilotResult || autoSteps.some((s) => s.status !== "pending")) && (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  {autoSteps.map((s) => (
                    <div
                      key={s.id}
                      className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-xs font-bold transition-colors ${
                        s.status === "done"
                          ? "border-[#14121B] bg-[#E2FCEF] text-[#055C42]"
                          : s.status === "running"
                          ? "border-[#14121B] bg-[#FFD22B] text-[#14121B]"
                          : s.status === "error"
                          ? "border-[#BE123C] bg-[#FFF0F3] text-[#9F1239]"
                          : "border-[#14121B]/15 bg-white text-[#635F75]"
                      }`}
                    >
                      {s.status === "done" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#055C42]" />
                      ) : s.status === "running" ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#14121B]" />
                      ) : s.status === "error" ? (
                        <div className="h-2.5 w-2.5 rounded-full bg-[#BE123C] shrink-0" />
                      ) : (
                        <div className="h-2 w-2 rounded-full bg-[#635F75]/40 shrink-0" />
                      )}
                      <span className="truncate">{s.label}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {autopilotError && (
            <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-4 py-3 text-xs font-bold text-[#9F1239]">
              {autopilotError}
            </div>
          )}

          <AnimatePresence>
            {autopilotResult && (
              <motion.div
                initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-[#14121B] bg-[#14EB9B] p-4 shadow-[4px_4px_0px_#14121B]"
              >
                <div className="text-sm text-[#14121B]">
                  <p className="font-extrabold">
                    Ready! {autopilotResult.leadsInserted} verified leads found &amp; {autopilotResult.draftsCount} personalized AI emails written.
                  </p>
                  <p className="text-xs font-medium text-[#14121B]/80 mt-0.5">
                    {autopilotResult.launched
                      ? `Campaign launched cleanly across connected inboxes (${autopilotResult.sentNow} sent immediately).`
                      : "Connect your Gmail or Subdomain inbox to start sending this sequence automatically."}
                  </p>
                  {autopilotResult.audienceNotice && (
                    <p className="text-xs font-bold text-[#14121B] mt-2 rounded-lg border border-[#14121B]/25 bg-[#FFF7D6] px-2.5 py-1.5">
                      {autopilotResult.audienceNotice}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {autopilotResult.needsInbox && (
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/inboxes">Connect Email Now</Link>
                    </Button>
                  )}
                  <Button size="sm" variant="ink" asChild>
                    <Link href={`/campaigns/${autopilotResult.campaignId}`}>
                      Open Emails &amp; Launch
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Clean 4-Metric Poster KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {KPI_ITEMS.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.label}
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: reduceMotion ? 0 : idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
            >
              <Card className={`${kpi.shadow} transition-transform duration-150 hover:-translate-y-0.5`}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                      {kpi.label}
                    </span>
                    <div className="mt-1 font-display text-3xl font-extrabold text-[#14121B] tabular-nums">
                      {loading ? "—" : kpi.value}
                    </div>
                  </div>
                  <div className={`rounded-xl border-2 border-[#14121B] p-2.5 ${kpi.iconBg}`}>
                    <Icon className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Bottom Quick-Access Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base font-extrabold">
              <span>Your Campaigns</span>
              <Link href="/campaigns" className="text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] hover:underline">
                View All
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <p className="text-xs font-medium text-[#4D4A5E] py-4 text-center">
                No campaigns yet — run 1-Click Autopilot above to create your first campaign automatically.
              </p>
            ) : (
              <div className="space-y-2.5">
                {campaigns.slice(0, 4).map((c) => (
                  <Link
                    key={c.id}
                    href={`/campaigns/${c.id}`}
                    className="flex items-center justify-between rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] px-3.5 py-2.5 hover:border-[#14121B] hover:bg-[#FFF7D6] transition-all"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#14121B]">{c.name}</p>
                      <p className="text-xs font-medium text-[#4D4A5E] tabular-nums">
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
            <CardTitle className="flex items-center justify-between text-base font-extrabold">
              <span>Connected Sender Emails</span>
              <Link href="/inboxes" className="text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] hover:underline">
                + Connect Email
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inboxes.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[#14121B]/30 bg-[#FAF7F0] p-5 text-center space-y-2.5">
                <p className="text-xs font-medium text-[#4D4A5E]">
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
                    className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-bold text-[#14121B]">{box.email}</p>
                      <p className="text-xs font-medium text-[#4D4A5E] tabular-nums">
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
