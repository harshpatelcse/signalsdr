"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  Lock,
  MessageSquare,
  Sparkles,
  Unlock,
  Upload,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, pollBackgroundJob } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";

interface CrossQuestion {
  id: string;
  field: string;
  question: string;
  why_it_matters?: string;
  quick_chips?: string[];
  suggested_answer?: string;
}

function OnboardingWorkflow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") || "";

  const [urlsInput, setUrlsInput] = useState(initialUrl);
  const [rawText, setRawText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [ingesting, setIngesting] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [autoFinishing, setAutoFinishing] = useState(false);
  const [locking, setLocking] = useState(false);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [error, setError] = useState("");

  const [profiles, setProfiles] = useState<any[]>([]);
  const [activeProfile, setActiveProfile] = useState<any | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [icpDraft, setIcpDraft] = useState<any | null>(null);
  const [showMarkdown, setShowMarkdown] = useState(false);

  useEffect(() => {
    apiRequest<{ profiles: any[] }>("/api/v1/context/profiles")
      .then((res) => {
        const list = res.profiles || [];
        setProfiles(list);
        if (!initialUrl && list.length > 0) {
          hydrateProfile(list[0]);
        }
      })
      .catch(() => {});
  }, [initialUrl]);

  function hydrateProfile(prof: any) {
    setActiveProfile(prof);
    const qList: CrossQuestion[] = prof.cross_questions || [];
    const initAnswers: Record<string, string> = {};
    qList.forEach((q) => {
      initAnswers[q.id] = q.suggested_answer || "";
    });
    setAnswers(initAnswers);
    setIcpDraft(prof.icp_blueprint || null);
  }

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    setIngesting(true);
    setError("");
    try {
      const form = new FormData();
      if (rawText.trim()) form.append("raw_text", rawText.trim());
      if (urlsInput.trim()) form.append("urls", urlsInput.trim());
      selectedFiles.forEach((f) => form.append("files", f));

      const res = await apiRequest<any>("/api/v1/context/ingest", {
        method: "POST",
        body: form,
        isFormData: true,
        preferDirect: true,
      });
      hydrateProfile(res);
      setProfiles((prev) => [res, ...prev.filter((p) => p.id !== res.id)]);
    } catch (err: any) {
      setError(err.message || "Context ingestion failed. Check URL or LLM API keys in Settings.");
    } finally {
      setIngesting(false);
    }
  }

  async function handleSynthesizeIcp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProfile) return;
    setSynthesizing(true);
    setError("");
    try {
      const qaPairs = (activeProfile.cross_questions || []).map((q: CrossQuestion) => ({
        id: q.id,
        field: q.field,
        question: q.question,
        answer: answers[q.id] || q.suggested_answer || "",
      }));
      const res = await apiRequest<any>(`/api/v1/context/${activeProfile.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ answers: qaPairs, lock_immediately: false }),
        preferDirect: true,
      });
      setActiveProfile(res);
      setIcpDraft(res.icp_blueprint);
    } catch (err: any) {
      setError(err.message || "Failed to synthesize ICP Blueprint.");
    } finally {
      setSynthesizing(false);
    }
  }

  async function handleAutoFinishFromQuestions() {
    if (!activeProfile) return;
    setAutoFinishing(true);
    setError("");
    try {
      const qaPairs = (activeProfile.cross_questions || []).map((q: CrossQuestion) => ({
        id: q.id,
        field: q.field,
        question: q.question,
        answer: answers[q.id] || q.suggested_answer || q.quick_chips?.[0] || "",
      }));
      const locked = await apiRequest<any>(`/api/v1/context/${activeProfile.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ answers: qaPairs, lock_immediately: true }),
        preferDirect: true,
      });
      const companyName =
        locked.business_summary?.company_name && locked.business_summary.company_name !== "Unknown"
          ? locked.business_summary.company_name
          : (locked.source_urls?.[0] || "Outbound").replace(/^https?:\/\//, "").split("/")[0];
      const camp = await apiRequest<any>("/api/v1/campaigns", {
        method: "POST",
        body: JSON.stringify({
          business_profile_id: locked.id,
          name: `${companyName} — Autonomous Outbound`,
        }),
      });
      const autoStart = await apiRequest<any>(`/api/v1/campaigns/${camp.id}/autopilot`, {
        method: "POST",
        body: JSON.stringify({ lead_limit: 5, auto_launch: true, async_mode: true }),
        preferDirect: true,
      });
      if (autoStart?.mode === "async" && autoStart?.job_id) {
        await pollBackgroundJob(autoStart.job_id);
      }
      router.push(`/campaigns/${camp.id}`);
    } catch (err: any) {
      setError(err.message || "Auto-finish failed.");
    } finally {
      setAutoFinishing(false);
    }
  }

  async function handleToggleLock(lock: boolean) {
    if (!activeProfile || !icpDraft) return;
    setLocking(true);
    setError("");
    try {
      const res = await apiRequest<any>(`/api/v1/context/${activeProfile.id}/icp`, {
        method: "POST",
        body: JSON.stringify({ icp_blueprint: icpDraft, is_icp_locked: lock }),
      });
      setActiveProfile(res);
      setIcpDraft(res.icp_blueprint);
      if (lock) {
        trackEvent("icp_locked", { profile_id: res.id });
      }
    } catch (err: any) {
      setError(err.message || "Failed to lock ICP Blueprint.");
    } finally {
      setLocking(false);
    }
  }

  async function handleCreateCampaignFromIcp() {
    if (!activeProfile) return;
    setCreatingCampaign(true);
    setError("");
    try {
      const companyName =
        activeProfile.business_summary?.company_name ||
        (activeProfile.source_urls?.[0] || "Outbound").replace(/^https?:\/\//, "").split("/")[0];
      const camp = await apiRequest<any>("/api/v1/campaigns", {
        method: "POST",
        body: JSON.stringify({
          business_profile_id: activeProfile.id,
          name: `${companyName} — Autonomous Outbound`,
        }),
      });
      router.push(`/campaigns/${camp.id}`);
    } catch (err: any) {
      setError(err.message || "Could not create campaign.");
    } finally {
      setCreatingCampaign(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
            Tell AI About Your Business
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Share your website, file, or pitch — AI asks a few quick questions, then builds everything for you.
          </p>
        </div>

        {profiles.length > 0 && (
          <select
            aria-label="Select existing business profile"
            value={activeProfile?.id || ""}
            onChange={(e) => {
              const found = profiles.find((p) => p.id === e.target.value);
              if (found) hydrateProfile(found);
            }}
            className="h-10 rounded-xl border-2 border-[#14121B] bg-white px-3 text-sm font-semibold text-[#14121B] shadow-[2px_2px_0px_#14121B]"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.business_summary?.company_name || p.source_urls?.[0] || "Saved Profile"}{" "}
                {p.is_icp_locked ? "(Locked)" : "(Draft)"}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-4 py-3 text-sm font-bold text-[#9F1239]">
          {error}
        </div>
      )}

      {/* Step 1: Multi-Modal Context Input */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
              <Globe className="h-4 w-4" strokeWidth={2} />
            </span>
            1. Drop Your Business Context
          </CardTitle>
          <CardDescription>
            Provide one or more website URLs, paste your pitch (up to 10,000 chars), or upload PDF / DOCX / TXT / MD files.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleIngest} className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label htmlFor="urlsInput" className="block text-sm font-bold text-[#14121B]">
                  Website URL(s)
                </label>
                <Input
                  id="urlsInput"
                  placeholder="https://yourcompany.com, https://yourcompany.com/pricing"
                  value={urlsInput}
                  onChange={(e) => setUrlsInput(e.target.value)}
                />
                <p className="text-xs text-[#4D4A5E]">
                  Automatically crawls Homepage, About, Pricing, and Case Studies into clean markdown.
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="fileUpload" className="block text-sm font-bold text-[#14121B]">
                  Upload Pitch Deck / Sales Doc (PDF, DOCX, TXT, MD &le; 10 MB)
                </label>
                <label
                  htmlFor="fileUpload"
                  className="flex h-10 cursor-pointer items-center justify-between rounded-xl border-2 border-dashed border-[#14121B]/50 bg-[#FAF7F0] px-3.5 text-sm font-medium text-[#4D4A5E] hover:border-[#4B2BFF] hover:bg-[#EDE9FF]/50 transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Upload className="h-4 w-4 text-[#4B2BFF] shrink-0" strokeWidth={2} />
                    {selectedFiles.length > 0
                      ? selectedFiles.map((f) => f.name).join(", ")
                      : "Choose PDF, DOCX, TXT, or MD file..."}
                  </span>
                  <input
                    id="fileUpload"
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md"
                    className="sr-only"
                    onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="rawText" className="block text-sm font-bold text-[#14121B]">
                  Quick Pitch / Product Notes
                </label>
                <span className="font-mono text-xs font-semibold text-[#635F75]">
                  {rawText.length} / 10,000
                </span>
              </div>
              <Textarea
                id="rawText"
                maxLength={10000}
                rows={4}
                placeholder="Describe what your product does, who gets the most value, pricing model, and best customer case study..."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <Button type="submit" disabled={ingesting}>
                {ingesting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Extracting &amp; Generating Cross-Questions...
                  </>
                ) : (
                  <>
                    Analyze Context &amp; Start AI Interview
                    <Sparkles className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Step 2: Extracted Business Summary + AI Cross-Questioning */}
      {activeProfile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Extracted Profile Card */}
          <Card className="lg:col-span-5 bg-[#FFFDF7]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#EDE9FF] p-1.5 text-[#371AD6]">
                    <FileText className="h-4 w-4" strokeWidth={2} />
                  </span>
                  Extracted Business Profile
                </CardTitle>
                <button
                  type="button"
                  onClick={() => setShowMarkdown((s) => !s)}
                  className="text-xs font-bold text-[#4B2BFF] hover:text-[#D8310E] hover:underline cursor-pointer"
                >
                  {showMarkdown ? "Hide Markdown" : "View Raw Markdown"}
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {showMarkdown ? (
                <pre className="max-h-96 overflow-auto rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-3.5 font-mono text-xs text-[#14121B] whitespace-pre-wrap">
                  {activeProfile.extracted_markdown || activeProfile.raw_text}
                </pre>
              ) : (
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#635F75]">
                      Company
                    </span>
                    <p className="font-bold text-[#14121B]">
                      {activeProfile.business_summary?.company_name || "Detected Business"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#635F75]">
                      Product &amp; Positioning
                    </span>
                    <p className="text-[#4D4A5E] leading-relaxed">
                      {activeProfile.business_summary?.product_summary || "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#635F75]">
                      Pricing Model
                    </span>
                    <p className="text-[#4D4A5E]">
                      {activeProfile.business_summary?.pricing_model || "Unknown"}
                    </p>
                  </div>
                  {(activeProfile.business_summary?.differentiators || []).length > 0 && (
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#635F75]">
                        Differentiators
                      </span>
                      <ul className="mt-1 list-disc pl-4 space-y-1 text-xs text-[#4D4A5E]">
                        {activeProfile.business_summary.differentiators.map((d: string, i: number) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* AI Cross-Questioning Interview */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FF4D24] p-1.5 text-[#14121B]">
                  <MessageSquare className="h-4 w-4" strokeWidth={2} />
                </span>
                2. AI Cross-Questioning ({(activeProfile.cross_questions || []).length} Targeted Questions)
              </CardTitle>
              <CardDescription>
                Click a quick-select chip or refine your answer so the AI locks an accurate ICP Blueprint.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSynthesizeIcp} className="space-y-5">
                {(activeProfile.cross_questions || []).map((q: CrossQuestion, idx: number) => (
                  <div
                    key={q.id}
                    className="rounded-2xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#4B2BFF]">
                        Q{idx + 1} &middot; {q.field}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#14121B]">{q.question}</p>
                    {q.why_it_matters && (
                      <p className="text-xs text-[#4D4A5E]">{q.why_it_matters}</p>
                    )}

                    {(q.quick_chips || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {q.quick_chips!.map((chip) => {
                          const selected = answers[q.id] === chip;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: chip }))}
                              className={`rounded-full border-2 border-[#14121B] px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                                selected
                                  ? "bg-[#14121B] text-[#FFD22B] shadow-[2px_2px_0px_#FF4D24]"
                                  : "bg-white text-[#14121B] hover:bg-[#FFF7D6]"
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <Input
                      placeholder="Type or refine your answer..."
                      value={answers[q.id] || ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                    />
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <Button type="submit" variant="outline" disabled={synthesizing || autoFinishing}>
                    {synthesizing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Building Target Profile...
                      </>
                    ) : (
                      <>
                        Review Target Profile
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="violet"
                    onClick={handleAutoFinishFromQuestions}
                    disabled={autoFinishing || synthesizing}
                  >
                    {autoFinishing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Finding Leads &amp; Writing Emails...
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        Auto-Build Campaign, Find Leads &amp; Write Emails
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 3: Structured Editable & Lockable ICP Blueprint */}
      {icpDraft && activeProfile && (
        <Card className={activeProfile.is_icp_locked ? "shadow-[6px_6px_0px_#14EB9B]" : ""}>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2.5">
                  <span>3. ICP &amp; Value Proposition Blueprint</span>
                  <Badge variant={activeProfile.is_icp_locked ? "emerald" : "amber"}>
                    {activeProfile.is_icp_locked ? (
                      <>
                        <Lock className="h-3 w-3" /> Locked &amp; Ready
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" /> Review &amp; Lock
                      </>
                    )}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Edit any field directly, lock the blueprint, and launch a campaign from it.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {activeProfile.is_icp_locked ? (
                  <Button
                    variant="outline"
                    onClick={() => handleToggleLock(false)}
                    disabled={locking}
                  >
                    <Unlock className="h-4 w-4" />
                    Unlock to Edit
                  </Button>
                ) : (
                  <Button onClick={() => handleToggleLock(true)} disabled={locking}>
                    {locking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    Lock ICP Blueprint
                  </Button>
                )}

                {activeProfile.is_icp_locked && (
                  <Button
                    variant="mint"
                    onClick={handleCreateCampaignFromIcp}
                    disabled={creatingCampaign}
                  >
                    {creatingCampaign ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Create Campaign &rarr;
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Target Industries (comma-separated)
              </label>
              <Input
                disabled={activeProfile.is_icp_locked}
                value={(icpDraft.target_industries || []).join(", ")}
                onChange={(e) =>
                  setIcpDraft({
                    ...icpDraft,
                    target_industries: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Buyer Personas / Job Titles
              </label>
              <Input
                disabled={activeProfile.is_icp_locked}
                value={(icpDraft.buyer_personas || []).join(", ")}
                onChange={(e) =>
                  setIcpDraft({
                    ...icpDraft,
                    buyer_personas: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Geographies
              </label>
              <Input
                disabled={activeProfile.is_icp_locked}
                value={(icpDraft.geographies || []).join(", ")}
                onChange={(e) =>
                  setIcpDraft({
                    ...icpDraft,
                    geographies: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Tone of Voice
              </label>
              <select
                disabled={activeProfile.is_icp_locked}
                value={icpDraft.tone_of_voice || "Direct"}
                onChange={(e) => setIcpDraft({ ...icpDraft, tone_of_voice: e.target.value })}
                className="flex h-10 w-full rounded-xl border-2 border-[#14121B]/80 bg-white px-3 text-sm font-medium text-[#14121B] disabled:opacity-60"
              >
                <option value="Direct">Direct</option>
                <option value="Consultative">Consultative</option>
                <option value="Casual">Casual</option>
              </select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Primary Pain Point
              </label>
              <Input
                disabled={activeProfile.is_icp_locked}
                value={icpDraft.primary_pain_point || ""}
                onChange={(e) => setIcpDraft({ ...icpDraft, primary_pain_point: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Value Proposition
              </label>
              <Textarea
                rows={2}
                disabled={activeProfile.is_icp_locked}
                value={icpDraft.value_proposition || ""}
                onChange={(e) => setIcpDraft({ ...icpDraft, value_proposition: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#4D4A5E]">
                Desired Low-Friction CTA
              </label>
              <Input
                disabled={activeProfile.is_icp_locked}
                value={icpDraft.desired_cta || ""}
                onChange={(e) => setIcpDraft({ ...icpDraft, desired_cta: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm font-medium text-[#4D4A5E]">Loading onboarding...</div>}>
      <OnboardingWorkflow />
    </Suspense>
  );
}
