"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, pollBackgroundJob } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";

const DYNAMIC_VARIABLES = [
  "{{first_name}}",
  "{{company_name}}",
  "{{job_title}}",
  "{{company_summary}}",
  "{{signals}}",
  "{{hiring_signal}}",
  "{{aeo_finding}}",
  "{{evidence}}",
  "{{tech_stack}}",
  "{{value_prop}}",
  "{{cta}}",
  "{{pain_point}}",
];

export default function CampaignStudioPage() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id || "";

  const [campaign, setCampaign] = useState<any | null>(null);
  const [inboxes, setInboxes] = useState<any[]>([]);
  const [drafts, setDrafts] = useState<any[]>([]);
  const [metricsData, setMetricsData] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<"studio" | "metrics">("studio");

  const [customPrompt, setCustomPrompt] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [steps, setSteps] = useState<any[]>([]);
  const [selectedInboxIds, setSelectedInboxIds] = useState<string[]>([]);
  const [scheduleWindow, setScheduleWindow] = useState<any>({
    days: [1, 2, 3, 4, 5],
    start_hour: 9,
    end_hour: 17,
    tz: "UTC",
  });
  const [abTestEnabled, setAbTestEnabled] = useState(false);
  const [abVariantB, setAbVariantB] = useState(
    "Lead with a 1-sentence observation from their hiring/AEO signal and ask a low-friction yes/no question."
  );
  const [timezoneAware, setTimezoneAware] = useState(true);
  const [preflight, setPreflight] = useState<any | null>(null);
  const [refreshingPreflight, setRefreshingPreflight] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [optimizingPrompt, setOptimizingPrompt] = useState(false);
  const [processingQueue, setProcessingQueue] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    if (!campaignId) return;
    const [camp, inboxRes, draftRes, metRes, preRes] = await Promise.all([
      apiRequest<any>(`/api/v1/campaigns/${campaignId}`),
      apiRequest<{ inboxes: any[] }>("/api/v1/inboxes"),
      apiRequest<{ drafts: any[] }>(`/api/v1/campaigns/${campaignId}/drafts`),
      apiRequest<any>(`/api/v1/campaigns/${campaignId}/metrics`),
      apiRequest<any>(`/api/v1/campaigns/${campaignId}/preflight`).catch(() => null),
    ]);
    setCampaign(camp);
    setCustomPrompt(camp.custom_prompt_template || "");
    setSystemPrompt(camp.system_prompt_template || "");
    setSteps(camp.sequence_steps || []);
    setSelectedInboxIds(camp.assigned_inbox_ids || []);
    setScheduleWindow(camp.schedule_window || { days: [1, 2, 3, 4, 5], start_hour: 9, end_hour: 17, tz: "UTC" });
    setAbTestEnabled(Boolean(camp.ab_test_enabled));
    setTimezoneAware(camp.timezone_aware !== undefined ? Boolean(camp.timezone_aware) : true);
    if (Array.isArray(camp.ab_variants) && camp.ab_variants.length > 1) {
      const bVar = camp.ab_variants.find((v: any) => v?.label === "B") || camp.ab_variants[1];
      if (bVar?.instruction) setAbVariantB(bVar.instruction);
    }
    setInboxes(inboxRes.inboxes || []);
    setDrafts(draftRes.drafts || []);
    setMetricsData(metRes);
    setPreflight(preRes);
  }, [campaignId]);

  async function refreshPreflight() {
    if (!campaignId) return;
    setRefreshingPreflight(true);
    try {
      const preRes = await apiRequest<any>(`/api/v1/campaigns/${campaignId}/preflight`);
      setPreflight(preRes);
    } catch {
      // ignore non-fatal preflight refresh error
    } finally {
      setRefreshingPreflight(false);
    }
  }

  useEffect(() => {
    loadAll().catch((err: any) => setError(err.message || "Failed to load campaign"));
  }, [loadAll]);

  async function handleSave() {
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const updated = await apiRequest<any>(`/api/v1/campaigns/${campaignId}`, {
        method: "PATCH",
        body: JSON.stringify({
          custom_prompt_template: customPrompt,
          system_prompt_template: systemPrompt,
          assigned_inbox_ids: selectedInboxIds,
          schedule_window: scheduleWindow,
          ab_test_enabled: abTestEnabled,
          ab_variants: abTestEnabled
            ? [
                { label: "A", instruction: "Use default ICP value-prop + direct question angle." },
                { label: "B", instruction: abVariantB },
              ]
            : [],
          timezone_aware: timezoneAware,
          sequence_steps: steps.map((s, idx) => ({
            step_order: idx + 1,
            delay_days: Number(s.delay_days || 0),
            prompt_instruction: s.prompt_instruction,
            reply_in_thread: idx > 0 ? Boolean(s.reply_in_thread) : false,
          })),
        }),
      });
      setCampaign(updated);
      await refreshPreflight();
      setFeedback("Prompt template, A/B settings, sequence timeline, and inbox rotation saved.");
    } catch (err: any) {
      setError(err.message || "Failed to save campaign settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateDrafts(sampleOnly: boolean) {
    setGenerating(true);
    setError("");
    setFeedback("");
    try {
      await handleSave();
      const res = await apiRequest<any>(`/api/v1/campaigns/${campaignId}/generate-drafts`, {
        method: "POST",
        body: JSON.stringify({ sample_only: sampleOnly, sample_size: 5 }),
        preferDirect: true,
      });
      setFeedback(
        `Generated ${res.drafts_count || 0} personalized emails across your sequence steps.`
      );
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Failed to generate drafts.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleUpdateDraft(draftId: string, subject: string, bodyText: string) {
    try {
      await apiRequest(`/api/v1/campaigns/${campaignId}/drafts/${draftId}`, {
        method: "PATCH",
        body: JSON.stringify({ subject, body_text: bodyText }),
      });
      setFeedback("Draft saved.");
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Could not update draft.");
    }
  }

  async function handleRegenerateLead(leadId: string) {
    setError("");
    try {
      await apiRequest(`/api/v1/campaigns/${campaignId}/drafts/regenerate-lead/${leadId}`, {
        method: "POST",
        preferDirect: true,
      });
      setFeedback("Regenerated personalized sequence for prospect.");
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Could not regenerate draft.");
    }
  }

  async function handleLaunch() {
    setLaunching(true);
    setError("");
    setFeedback("");
    try {
      await handleSave();
      const res = await apiRequest<any>(`/api/v1/campaigns/${campaignId}/launch`, {
        method: "POST",
      });
      trackEvent("campaign_launched", {
        campaign_id: campaignId,
        queued: res.queued_step1_emails,
      });
      setFeedback(
        `Campaign launched! Queued ${res.queued_step1_emails} Step-1 emails across ${res.inboxes_in_rotation.join(", ")}.`
      );
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Launch failed.");
    } finally {
      setLaunching(false);
    }
  }

  async function handleToggleCampaignStatus() {
    if (!campaign) return;
    const next = campaign.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    try {
      const updated = await apiRequest<any>(`/api/v1/campaigns/${campaignId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setCampaign(updated);
      setFeedback(`Campaign status updated to ${next}.`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleProcessQueue() {
    setProcessingQueue(true);
    setError("");
    setFeedback("");
    try {
      const res = await apiRequest<any>(`/api/v1/campaigns/${campaignId}/process-queue`, {
        method: "POST",
      });
      setFeedback(
        `Queue run complete: ${res.sent ?? 0} sent, ${res.deferred ?? 0} deferred to next window, ${res.cancelled ?? 0} suppressed/stopped.`
      );
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Failed to process due queue.");
    } finally {
      setProcessingQueue(false);
    }
  }

  async function handleAutoRunCampaign() {
    setAutoRunning(true);
    setError("");
    setFeedback("");
    try {
      await handleSave();
      const autoStart = await apiRequest<any>(`/api/v1/campaigns/${campaignId}/autopilot`, {
        method: "POST",
        body: JSON.stringify({ lead_limit: 5, auto_launch: true, async_mode: true }),
        preferDirect: true,
      });
      const res =
        autoStart?.mode === "async" && autoStart?.job_id
          ? await pollBackgroundJob<any>(autoStart.job_id)
          : autoStart;
      const leadMsg = res.discovery ? `${res.discovery.inserted} leads discovered` : "existing leads ready";
      const launchMsg = res.launch
        ? `launched (${res.queue_dispatch?.sent || 0} sent immediately)`
        : res.needs_inbox
        ? "connect an email in Connected Emails to launch"
        : "ready to launch";
      const notice = res.audience_notice || res.discovery?.audience_notice || "";
      setFeedback(
        `Auto-complete finished: ${leadMsg}, ${res.drafts_generated} drafts ready — ${launchMsg}.` +
          (notice ? ` Note: ${notice}` : "")
      );
      await loadAll();
    } catch (err: any) {
      setError(err.message || "Auto-run failed.");
    } finally {
      setAutoRunning(false);
    }
  }

  async function handleOptimizePrompt() {
    setOptimizingPrompt(true);
    setError("");
    setFeedback("");
    try {
      const res = await apiRequest<{ optimized_prompt: string; rationale: string }>(
        `/api/v1/campaigns/${campaignId}/optimize-prompt`,
        {
          method: "POST",
          body: JSON.stringify({ prompt_template: customPrompt }),
          preferDirect: true,
        }
      );
      setCustomPrompt(res.optimized_prompt);
      setFeedback(`Prompt improved by AI: ${res.rationale}`);
    } catch (err: any) {
      setError(err.message || "Could not optimize prompt.");
    } finally {
      setOptimizingPrompt(false);
    }
  }

  if (!campaign) {
    return (
      <div className="p-8 text-sm font-medium text-[#4D4A5E]">
        {error ? <span className="text-[#BE123C] font-bold">{error}</span> : "Loading Campaign Studio..."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
              {campaign.name}
            </h1>
            <Badge variant={campaign.status === "ACTIVE" ? "emerald" : "slate"}>
              {campaign.status}
            </Badge>
          </div>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Customize your AI email prompt, follow-up delays, and automated sending schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={handleAutoRunCampaign} disabled={autoRunning}>
            {autoRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4 text-[#FF4D24]" />}
            Auto-Fill Leads &amp; Write Emails
          </Button>
          <Button variant="outline" asChild>
            <Link href="/leads">Manage Leads</Link>
          </Button>
          <Button variant="outline" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save
          </Button>
          {campaign.status === "ACTIVE" || campaign.status === "PAUSED" ? (
            <Button variant="secondary" onClick={handleToggleCampaignStatus}>
              {campaign.status === "ACTIVE" ? (
                <>
                  <Pause className="h-4 w-4" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Resume
                </>
              )}
            </Button>
          ) : null}
          <Button variant="mint" onClick={handleLaunch} disabled={launching}>
            {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
            Launch Campaign
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border-2 border-[#14121B] bg-[#E2FCEF] px-4 py-3 text-sm font-bold text-[#055C42] shadow-[3px_3px_0px_#14121B] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#055C42]" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-4 py-3 text-sm font-bold text-[#9F1239]">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b-2 border-[#14121B]/15">
        <button
          type="button"
          onClick={() => setActiveTab("studio")}
          className={`relative px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "studio"
              ? "text-[#14121B]"
              : "text-[#4D4A5E] hover:text-[#14121B]"
          }`}
        >
          Prompt Studio &amp; Drafts ({drafts.length})
          {activeTab === "studio" && (
            <motion.span
              layoutId="campaign-tab-underline"
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="absolute inset-x-0 -bottom-[2px] h-[3px] bg-[#FF4D24]"
            />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("metrics")}
          className={`relative px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === "metrics"
              ? "text-[#14121B]"
              : "text-[#4D4A5E] hover:text-[#14121B]"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Campaign Analytics
          {activeTab === "metrics" && (
            <motion.span
              layoutId="campaign-tab-underline"
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="absolute inset-x-0 -bottom-[2px] h-[3px] bg-[#FF4D24]"
            />
          )}
        </button>
      </div>

      {activeTab === "studio" ? (
        <div className="space-y-6">
          {preflight && (
            <div className="rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[4px_4px_0px_#14121B] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="rounded-xl border-2 border-[#14121B] bg-[#E2FCEF] p-2.5 text-[#055C42]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-[#14121B]">
                      Pre-Flight Deliverability &amp; Copy Audit
                    </span>
                    <Badge
                      variant={
                        preflight.readiness_score >= 84
                          ? "emerald"
                          : preflight.readiness_score >= 65
                          ? "amber"
                          : "rose"
                      }
                    >
                      Grade {preflight.grade} ({preflight.readiness_score}/100)
                    </Badge>
                    <Badge variant="cobalt">Avg Copy QA: {preflight.avg_copy_qa_score}/100</Badge>
                    <Badge variant="slate">
                      {preflight.leads_valid}/{preflight.leads_total} Valid Leads
                    </Badge>
                  </div>
                  {(preflight.warnings || []).length > 0 ? (
                    <ul className="space-y-0.5 text-xs font-medium text-[#B02405]">
                      {preflight.warnings.map((w: string, idx: number) => (
                        <li key={idx}>&bull; {w}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs font-semibold text-[#055C42]">
                      All DNS, lead hygiene, inbox rotation, and Copy QA checks passed cleanly.
                    </p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={refreshPreflight}
                disabled={refreshingPreflight}
              >
                {refreshingPreflight ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Re-Audit
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Prompt Editor, Sequence Steps, Schedule Window, Inboxes */}
          <div className="lg:col-span-6 space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <CardTitle>Custom AI Prompt Studio</CardTitle>
                    <CardDescription>
                      Click any variable pill to insert live lead context. Supports Spintax{" "}
                      <code className="font-mono text-[11px] bg-[#FAF7F0] px-1 rounded">{"{Hi|Hello}"}</code> and Liquid{" "}
                      <code className="font-mono text-[11px] bg-[#FAF7F0] px-1 rounded">{"{% if hiring_signal %}...{% endif %}"}</code>.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleOptimizePrompt}
                    disabled={optimizingPrompt}
                  >
                    {optimizingPrompt ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[#FF4D24]" />
                    )}
                    AI Improve Prompt
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {DYNAMIC_VARIABLES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setCustomPrompt((prev) => `${prev} ${v}`)}
                      className="rounded-lg border-2 border-[#14121B] bg-[#EDE9FF] px-2.5 py-1 font-mono text-xs font-bold text-[#371AD6] hover:bg-[#FFD22B] hover:text-[#14121B] transition-colors cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                    User Prompt Template
                  </label>
                  <Textarea
                    rows={5}
                    className="font-mono text-xs leading-relaxed"
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                  />
                </div>

                <details className="rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] px-3 py-2">
                  <summary className="cursor-pointer text-xs font-bold text-[#4D4A5E]">
                    Optional: Advanced AI Persona Instruction
                  </summary>
                  <div className="mt-2">
                    <Input
                      placeholder="e.g. Write like a pragmatic engineering founder. Never use exclamation marks."
                      value={systemPrompt}
                      onChange={(e) => setSystemPrompt(e.target.value)}
                    />
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* Sequence Steps Timeline */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Multi-Step Sequence Timeline</CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSteps((prev) => [
                        ...prev,
                        {
                          step_order: prev.length + 1,
                          delay_days: 4,
                          prompt_instruction: "Brief polite follow-up.",
                          reply_in_thread: true,
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Step
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#4B2BFF]">
                        Step {idx + 1} {idx === 0 ? "(Initial)" : `(Wait +${step.delay_days}d · Re: Thread)`}
                      </span>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#4D4A5E] hover:text-[#BE123C] cursor-pointer"
                          aria-label="Remove step"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      {idx > 0 && (
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={step.delay_days}
                          onChange={(e) => {
                            const next = [...steps];
                            next[idx] = { ...next[idx], delay_days: Number(e.target.value) };
                            setSteps(next);
                          }}
                          title="Delay days after previous step"
                        />
                      )}
                      <Input
                        className={idx > 0 ? "sm:col-span-3" : "sm:col-span-4"}
                        value={step.prompt_instruction}
                        onChange={(e) => {
                          const next = [...steps];
                          next[idx] = { ...next[idx], prompt_instruction: e.target.value };
                          setSteps(next);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Subdomain Rotation & Window */}
            <Card>
              <CardHeader>
                <CardTitle>Subdomain Rotation &amp; Sending Window</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                    Assigned Subdomain Inboxes
                  </label>
                  {inboxes.length === 0 ? (
                    <p className="text-xs font-semibold text-[#D8310E]">
                      No inboxes connected yet.{" "}
                      <Link href="/inboxes" className="font-bold underline">
                        Connect subdomain inboxes &rarr;
                      </Link>
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {inboxes.map((box) => {
                        const checked = selectedInboxIds.includes(box.id);
                        return (
                          <label
                            key={box.id}
                            className="flex items-center justify-between rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] px-3 py-2 text-xs cursor-pointer hover:border-[#14121B] hover:bg-[#FFF7D6]"
                          >
                            <span className="flex items-center gap-2 font-mono font-bold text-[#14121B]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedInboxIds((prev) => [...prev, box.id]);
                                  } else {
                                    setSelectedInboxIds((prev) => prev.filter((id) => id !== box.id));
                                  }
                                }}
                              />
                              {box.email}
                            </span>
                            <Badge variant={box.health_status === "ACTIVE" ? "emerald" : "amber"}>
                              {box.sent_today}/{box.daily_limit}/day
                            </Badge>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#4D4A5E]">Start Hour</label>
                    <Input
                      type="number"
                      min={0}
                      max={23}
                      value={scheduleWindow.start_hour}
                      onChange={(e) =>
                        setScheduleWindow({ ...scheduleWindow, start_hour: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#4D4A5E]">End Hour</label>
                    <Input
                      type="number"
                      min={1}
                      max={23}
                      value={scheduleWindow.end_hour}
                      onChange={(e) =>
                        setScheduleWindow({ ...scheduleWindow, end_hour: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#4D4A5E]">Fallback Window TZ</label>
                    <Input
                      value={scheduleWindow.tz || "UTC"}
                      onChange={(e) =>
                        setScheduleWindow({ ...scheduleWindow, tz: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-start gap-2.5 rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-3 text-xs cursor-pointer hover:border-[#14121B]">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={timezoneAware}
                      onChange={(e) => setTimezoneAware(e.target.checked)}
                    />
                    <div>
                      <span className="font-extrabold text-[#14121B] inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#4B2BFF]" />
                        Recipient Timezone Matching
                      </span>
                      <p className="text-[11px] text-[#4D4A5E] mt-0.5">
                        Auto-schedules emails in each prospect&rsquo;s local business hours.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-3 text-xs cursor-pointer hover:border-[#14121B]">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={abTestEnabled}
                      onChange={(e) => setAbTestEnabled(e.target.checked)}
                    />
                    <div>
                      <span className="font-extrabold text-[#14121B] inline-flex items-center gap-1">
                        <FlaskConical className="h-3.5 w-3.5 text-[#FF4D24]" />
                        50/50 A/B Angle Split Test
                      </span>
                      <p className="text-[11px] text-[#4D4A5E] mt-0.5">
                        Splits prospects between Variant A and a distinct Variant B hook.
                      </p>
                    </div>
                  </label>
                </div>

                {abTestEnabled && (
                  <div className="space-y-1.5 rounded-xl border-2 border-[#14121B]/20 bg-[#FFF7D6] p-3">
                    <label className="text-xs font-extrabold text-[#14121B]">
                      Variant B Creative Angle Instruction
                    </label>
                    <Input
                      value={abVariantB}
                      onChange={(e) => setAbVariantB(e.target.value)}
                      placeholder="e.g., Lead with AEO schema finding and offer a 60s Loom teardown."
                      className="bg-white text-xs"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Live AI Draft Generation & Approval */}
          <div className="lg:col-span-6 space-y-4">
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle>Personalized Draft Previewer</CardTitle>
                    <CardDescription>
                      Inspect, tweak, and approve personalized emails before queuing.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleGenerateDrafts(true)}
                      disabled={generating}
                    >
                      {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Preview 5 Samples
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleGenerateDrafts(false)}
                      disabled={generating}
                    >
                      {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Generate Full Batch
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 max-h-[820px] overflow-y-auto">
                {drafts.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#14121B]/30 bg-[#FAF7F0] p-8 text-center text-sm font-medium text-[#4D4A5E]">
                    No drafts generated yet. Add verified leads in{" "}
                    <Link href="/leads" className="font-bold text-[#4B2BFF] hover:underline">
                      Leads &amp; Verify
                    </Link>{" "}
                    and click &ldquo;Preview 5 Samples&rdquo;.
                  </div>
                ) : (
                  drafts.map((d) => (
                    <DraftEditorCard
                      key={d.id}
                      draft={d}
                      onSave={handleUpdateDraft}
                      onRegenerate={handleRegenerateLead}
                    />
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-[#14121B] bg-white p-4 shadow-[4px_4px_0px_#14121B]">
            <div>
              <h2 className="font-display text-base font-extrabold text-[#14121B]">
                Automation Queue &amp; Delivery Metrics
              </h2>
              <p className="text-xs font-medium text-[#4D4A5E]">
                Interval dispatcher runs automatically every 60s across active subdomain inboxes.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleProcessQueue}
              disabled={processingQueue}
            >
              {processingQueue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Process Due Queue Now
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: "Sent", val: metricsData?.metrics?.sent || 0 },
              { label: "Delivered %", val: `${metricsData?.metrics?.delivery_rate_pct ?? 100}%` },
              { label: "Queued", val: metricsData?.metrics?.queued || 0 },
              { label: "Bounced", val: metricsData?.metrics?.bounced || 0 },
              { label: "Replied", val: metricsData?.metrics?.replied || 0 },
              { label: "Reply Rate", val: `${metricsData?.metrics?.reply_rate_pct ?? 0}%` },
            ].map((m) => (
              <Card key={m.label}>
                <CardContent className="p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">{m.label}</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-[#14121B] tabular-nums">{m.val}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {(metricsData?.ab_variants || []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-[#FF4D24]" />
                  A/B Variant Reply Scoreboard
                </CardTitle>
                <CardDescription>
                  Step-1 variant attribution comparing sent volume vs. replies and booked calls.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(metricsData?.ab_variants || []).map((ab: any) => (
                    <div
                      key={ab.variant}
                      className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant={ab.variant === "B" ? "violet" : "cobalt"}>
                          Variant {ab.variant}
                        </Badge>
                        <span className="font-mono text-sm font-extrabold text-[#055C42]">
                          {ab.reply_rate_pct}% reply rate
                        </span>
                      </div>
                      <div className="pt-1 text-xs font-semibold text-[#4D4A5E]">
                        {ab.sent} sent &middot; {ab.replied} replied / booked
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Per-Subdomain Inbox Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-y-2 border-[#14121B]/15 bg-[#FAF7F0] text-xs font-bold uppercase text-[#4D4A5E]">
                    <tr>
                      <th className="px-6 py-3">Subdomain Inbox</th>
                      <th className="px-6 py-3">Health</th>
                      <th className="px-6 py-3">Sent</th>
                      <th className="px-6 py-3">Queued</th>
                      <th className="px-6 py-3">Bounced</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14121B]/10">
                    {(metricsData?.inboxes || []).map((box: any) => (
                      <tr key={box.id}>
                        <td className="px-6 py-3 font-mono text-xs font-bold text-[#14121B]">{box.email}</td>
                        <td className="px-6 py-3">
                          <Badge variant={box.health_status === "ACTIVE" ? "emerald" : "amber"}>
                            {box.health_status}
                          </Badge>
                        </td>
                        <td className="px-6 py-3 font-mono text-xs tabular-nums">{box.sent}</td>
                        <td className="px-6 py-3 font-mono text-xs tabular-nums">{box.queued}</td>
                        <td className="px-6 py-3 font-mono text-xs tabular-nums">{box.bounced}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function DraftEditorCard({
  draft,
  onSave,
  onRegenerate,
}: {
  draft: any;
  onSave: (id: string, subject: string, body: string) => Promise<void>;
  onRegenerate: (leadId: string) => Promise<void>;
}) {
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body_text);
  const [dirty, setDirty] = useState(false);
  const [regenLoading, setRegenLoading] = useState(false);

  const wordCount = body.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="rounded-2xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs">
          <span className="font-bold text-[#14121B]">{draft.lead_name || draft.lead_email}</span>{" "}
          <span className="text-[#4D4A5E]">&middot; {draft.company_name}</span>
          <span className="ml-2 font-mono text-[11px] text-[#635F75]">via {draft.from_email}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="cobalt">Step {draft.step_number}</Badge>
          {draft.variant_label && (
            <Badge variant={draft.variant_label === "B" ? "violet" : "slate"}>
              Var {draft.variant_label}
            </Badge>
          )}
          {typeof draft.qa_score === "number" && (
            <Badge
              variant={
                draft.qa_score >= 85
                  ? "emerald"
                  : draft.qa_score >= 70
                  ? "amber"
                  : "rose"
              }
            >
              QA {draft.qa_score}/100
            </Badge>
          )}
          <Badge
            variant={
              draft.status === "SENT"
                ? "emerald"
                : draft.status === "CANCELLED"
                ? "rose"
                : "slate"
            }
          >
            {draft.status}
          </Badge>
        </div>
      </div>

      <Input
        disabled={draft.status !== "DRAFT"}
        value={subject}
        onChange={(e) => {
          setSubject(e.target.value);
          setDirty(true);
        }}
        className="bg-white font-semibold text-xs"
      />

      <Textarea
        disabled={draft.status !== "DRAFT"}
        rows={4}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setDirty(true);
        }}
        className="bg-white text-xs leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4D4A5E]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono font-semibold">{wordCount} words</span>
          {draft.scheduled_at && (
            <span className="font-mono font-bold text-[#4B2BFF]">
              Scheduled: {new Date(draft.scheduled_at).toLocaleString()}
            </span>
          )}
          {(draft.spam_warnings || []).length > 0 && (
            <span className="inline-flex items-center gap-1 text-[#D8310E] font-bold">
              <AlertTriangle className="h-3.5 w-3.5" />
              Spam words: {draft.spam_warnings.join(", ")}
            </span>
          )}
          {(draft.qa_warnings || []).filter((w: string) => !String(w).toLowerCase().includes("spam")).length > 0 && (
            <span className="inline-flex items-center gap-1 text-[#9E5300] font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" />
              QA: {(draft.qa_warnings || []).filter((w: string) => !String(w).toLowerCase().includes("spam")).slice(0, 2).join(" · ")}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {draft.status === "DRAFT" && draft.step_number === 1 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={regenLoading}
              onClick={async () => {
                setRegenLoading(true);
                await onRegenerate(draft.lead_id);
                setRegenLoading(false);
              }}
            >
              {regenLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Regenerate
            </Button>
          )}
          {dirty && draft.status === "DRAFT" && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await onSave(draft.id, subject, body);
                setDirty(false);
              }}
            >
              Save Edit
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
