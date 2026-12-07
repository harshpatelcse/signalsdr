"use client";

import React, { useEffect, useState } from "react";
import {
  Ban,
  BellRing,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Webhook,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, getPublicWebhookUrl } from "@/lib/api";

const BYOK_FIELDS = [
  { key: "gemini_api_key", label: "Google Gemini API Key (AI Studio)" },
  { key: "groq_api_key", label: "Groq API Key" },
  { key: "openrouter_api_key", label: "OpenRouter API Key" },
  { key: "openai_api_key", label: "OpenAI API Key (Optional)" },
  { key: "anthropic_api_key", label: "Anthropic API Key (Optional)" },
  { key: "apollo_api_key", label: "Apollo.io API Key (Lead Enrichment)" },
  { key: "hunter_api_key", label: "Hunter.io API Key (Domain Search)" },
];

export default function SettingsPage() {
  const [overview, setOverview] = useState<any | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [suppressionText, setSuppressionText] = useState("");
  const [savingKeys, setSavingKeys] = useState(false);
  const [addingSup, setAddingSup] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [updatingPw, setUpdatingPw] = useState(false);
  const [outboundWebhooks, setOutboundWebhooks] = useState<Array<{ type: string; url: string; events?: string[]; enabled?: boolean }>>([]);
  const [newHookType, setNewHookType] = useState<"slack" | "discord" | "telegram" | "custom">("slack");
  const [newHookUrl, setNewHookUrl] = useState("");
  const [calBookingUrl, setCalBookingUrl] = useState("");
  const [savingHooks, setSavingHooks] = useState(false);
  const [testingHooks, setTestingHooks] = useState(false);
  const [visitors, setVisitors] = useState<any[]>([]);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function loadOverview() {
    const [res, visRes] = await Promise.all([
      apiRequest<any>("/api/v1/settings/overview"),
      apiRequest<{ visitors: any[] }>("/api/v1/tools/visitors").catch(() => ({ visitors: [] })),
    ]);
    setOverview(res);
    setOutboundWebhooks(Array.isArray(res?.outbound_webhooks) ? res.outbound_webhooks : []);
    setCalBookingUrl(res?.cal_booking_url || "");
    setVisitors(visRes?.visitors || []);
  }

  useEffect(() => {
    loadOverview().catch((e: any) => setError(e.message));
  }, []);

  async function handleSaveKeys(e: React.FormEvent) {
    e.preventDefault();
    setSavingKeys(true);
    setError("");
    setFeedback("");
    try {
      const payload: Record<string, string> = {};
      Object.entries(keyDrafts).forEach(([k, v]) => {
        if (v !== undefined) payload[k] = v;
      });
      await apiRequest("/api/v1/settings/byok", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setKeyDrafts({});
      setFeedback("BYOK keys encrypted with AES-256-GCM and stored in your workspace vault.");
      await loadOverview();
    } catch (err: any) {
      setError(err.message || "Failed to save keys.");
    } finally {
      setSavingKeys(false);
    }
  }

  async function handleResetCircuits() {
    await apiRequest("/api/v1/settings/llm-circuits/reset", { method: "POST" });
    setFeedback("All LLM circuit breakers reset.");
    await loadOverview();
  }

  async function handleAddSuppression(e: React.FormEvent) {
    e.preventDefault();
    const entries = suppressionText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length === 0) return;
    setAddingSup(true);
    setError("");
    try {
      const res = await apiRequest<{ added: number }>("/api/v1/settings/suppression", {
        method: "POST",
        body: JSON.stringify({ entries, reason: "MANUAL" }),
      });
      setSuppressionText("");
      setFeedback(`Added ${res.added} entries to Global Suppression List.`);
      await loadOverview();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAddingSup(false);
    }
  }

  async function handleDeleteSuppression(id: string) {
    await apiRequest(`/api/v1/settings/suppression/${id}`, { method: "DELETE" });
    await loadOverview();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setUpdatingPw(true);
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setFeedback("Password updated cleanly.");
    } catch (err: any) {
      setError(err.message || "Failed to update password.");
    } finally {
      setUpdatingPw(false);
    }
  }

  async function handleSaveWebhooksAndCalendar(nextHooks = outboundWebhooks, nextCalUrl = calBookingUrl) {
    setSavingHooks(true);
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/v1/settings/webhooks", {
        method: "PUT",
        body: JSON.stringify({
          outbound_webhooks: nextHooks.map((h) => ({
            type: h.type || "slack",
            url: h.url,
            events: h.events || ["reply.interested", "meeting.booked", "inbox.paused", "visitor.detected"],
            enabled: h.enabled !== false,
          })),
          cal_booking_url: nextCalUrl,
        }),
      });
      setFeedback("Outbound webhooks and Cal.com booking automation settings saved.");
      await loadOverview();
    } catch (err: any) {
      setError(err.message || "Failed to save webhooks or calendar settings.");
    } finally {
      setSavingHooks(false);
    }
  }

  async function handleTestWebhooks() {
    setTestingHooks(true);
    setError("");
    setFeedback("");
    try {
      const res = await apiRequest<{ delivered: number; configured: number }>("/api/v1/settings/webhooks/test", {
        method: "POST",
      });
      setFeedback(`Delivered ${res.delivered} of ${res.configured} outbound webhook test alert(s).`);
    } catch (err: any) {
      setError(err.message || "Webhook test failed.");
    } finally {
      setTestingHooks(false);
    }
  }

  const fullWebhookUrl = overview?.webhook_path ? getPublicWebhookUrl(overview.webhook_path) : "";
  const calWebhookUrl = overview?.cal_webhook_path ? getPublicWebhookUrl(overview.cal_webhook_path) : "";
  const visitorPixelEndpoint = getPublicWebhookUrl("/api/v1/tools/visitor-pixel");
  const visitorSnippet = overview?.visitor_pixel_token
    ? `<script>fetch("${visitorPixelEndpoint}",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:"${overview.visitor_pixel_token}",page_path:location.pathname,referrer:document.referrer})});</script>`
    : "";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
          Settings, BYOK Vault &amp; Global Suppression
        </h1>
        <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
          Bring your own encrypted LLM/Lead API keys, inspect multi-provider circuit breakers, and enforce workspace-wide opt-outs.
        </p>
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

      {/* Workspace Usage, Bounce Webhook & Security Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#14EB9B] p-1.5 text-[#14121B]">
                  <Webhook className="h-4 w-4" strokeWidth={2} />
                </span>
                Workspace Quotas &amp; Provider Webhook
              </CardTitle>
              <Badge variant="violet">{overview?.workspace?.plan_tier || "FREE"} PLAN</Badge>
            </div>
            <CardDescription>
              Zero-key usage telemetry and signed webhook URL for send-only bounce &amp; complaint auto-suppression (Brevo / Resend).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                <p className="text-[11px] font-bold uppercase text-[#4D4A5E]">Sent Today</p>
                <p className="font-mono text-lg font-extrabold text-[#14121B]">
                  {overview?.usage?.sent_today ?? 0}/{overview?.usage?.daily_send_cap ?? 30}
                </p>
              </div>
              <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                <p className="text-[11px] font-bold uppercase text-[#4D4A5E]">Total Leads</p>
                <p className="font-mono text-lg font-extrabold text-[#14121B]">{overview?.usage?.total_leads ?? 0}</p>
              </div>
              <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                <p className="text-[11px] font-bold uppercase text-[#4D4A5E]">Campaigns</p>
                <p className="font-mono text-lg font-extrabold text-[#14121B]">{overview?.usage?.total_campaigns ?? 0}</p>
              </div>
              <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                <p className="text-[11px] font-bold uppercase text-[#4D4A5E]">Active Inboxes</p>
                <p className="font-mono text-lg font-extrabold text-[#055C42]">{overview?.usage?.active_inboxes ?? 0}</p>
              </div>
            </div>

            {fullWebhookUrl && (
              <div className="rounded-xl border-2 border-[#14121B] bg-[#EDE9FF]/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#14121B]">Brevo / Resend Bounce Webhook URL</p>
                  <p className="truncate font-mono text-[11px] text-[#4D4A5E]">{fullWebhookUrl}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(fullWebhookUrl);
                    setFeedback("Copied provider webhook URL to clipboard.");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy URL
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
                <Lock className="h-4 w-4" strokeWidth={2} />
              </span>
              Account Security
            </CardTitle>
            <CardDescription>Rotate your workspace login password cleanly anytime.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <Input
                type="password"
                required
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <Input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={updatingPw}>
                {updatingPw ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Outbound Webhooks (Slack/Discord/Telegram), Cal.com Auto-Stop & Website Visitor Pixel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
                  <BellRing className="h-4 w-4" strokeWidth={2} />
                </span>
                Slack, Discord, Telegram &amp; Cal.com Automation
              </CardTitle>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleTestWebhooks}
                disabled={testingHooks || outboundWebhooks.length === 0}
              >
                {testingHooks ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Send Test Alert"}
              </Button>
            </div>
            <CardDescription>
              Fire instant alerts on positive replies, Cal.com bookings, inbox pauses, or corporate website visits. Zero-cost webhooks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-3.5">
              <label className="text-xs font-extrabold text-[#14121B] inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#4B2BFF]" />
                Default Cal.com Booking Link (Auto-stops sequence when prospect books)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  placeholder="https://cal.com/your-name/15min"
                  value={calBookingUrl}
                  onChange={(e) => setCalBookingUrl(e.target.value)}
                  className="bg-white"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={savingHooks}
                  onClick={() => handleSaveWebhooksAndCalendar(outboundWebhooks, calBookingUrl)}
                >
                  {savingHooks ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Save All"}
                </Button>
              </div>
              {calWebhookUrl && (
                <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#14121B]/20 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#14121B]">Cal.com Webhook Receiver URL</p>
                    <p className="truncate font-mono text-[10px] text-[#4D4A5E]">{calWebhookUrl}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(calWebhookUrl);
                      setFeedback("Copied Cal.com webhook URL to clipboard.");
                    }}
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#4D4A5E]">
                Outbound Webhook Endpoints ({outboundWebhooks.length})
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Webhook channel type"
                  value={newHookType}
                  onChange={(e) => setNewHookType(e.target.value as any)}
                  className="h-10 rounded-xl border-2 border-[#14121B]/80 bg-white px-3 text-sm font-semibold text-[#14121B]"
                >
                  <option value="slack">Slack Webhook</option>
                  <option value="discord">Discord Webhook</option>
                  <option value="telegram">Telegram Bot URL</option>
                  <option value="custom">Custom JSON Webhook</option>
                </select>
                <Input
                  placeholder="https://hooks.slack.com/services/..."
                  value={newHookUrl}
                  onChange={(e) => setNewHookUrl(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingHooks || newHookUrl.trim().length < 8}
                  onClick={async () => {
                    const next = [
                      ...outboundWebhooks,
                      {
                        type: newHookType,
                        url: newHookUrl.trim(),
                        events: ["reply.interested", "meeting.booked", "inbox.paused", "visitor.detected"],
                        enabled: true,
                      },
                    ];
                    setOutboundWebhooks(next);
                    setNewHookUrl("");
                    await handleSaveWebhooksAndCalendar(next, calBookingUrl);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>

              {outboundWebhooks.length === 0 ? (
                <p className="text-xs font-medium text-[#635F75]">
                  No outbound webhooks added yet. Connect a free Slack or Discord incoming webhook URL above.
                </p>
              ) : (
                <div className="space-y-2">
                  {outboundWebhooks.map((hook, idx) => (
                    <div
                      key={`${hook.type}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="cobalt" className="uppercase">{hook.type}</Badge>
                        <span className="truncate font-mono text-[11px] text-[#14121B]">{hook.url}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = outboundWebhooks.filter((_, i) => i !== idx);
                          setOutboundWebhooks(next);
                          await handleSaveWebhooksAndCalendar(next, calBookingUrl);
                        }}
                        className="rounded-lg p-1 text-[#635F75] hover:bg-[#FFF0F3] hover:text-[#BE123C] cursor-pointer"
                        aria-label="Remove webhook"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#E2FCEF] p-1.5 text-[#055C42]">
                  <Eye className="h-4 w-4" strokeWidth={2} />
                </span>
                Website Visitor Pixel (Free ASN)
              </CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={() => loadOverview()}>
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
            <CardDescription>
              De-anonymize corporate rDNS/ASN traffic on your pricing or docs page while filtering residential ISPs &amp; bots.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {visitorSnippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-[#4D4A5E]">1-Line Embed Script</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(visitorSnippet);
                      setFeedback("Copied Website Visitor Pixel snippet to clipboard.");
                    }}
                  >
                    <Copy className="h-3 w-3" />
                    Copy Script
                  </Button>
                </div>
                <pre className="max-h-24 overflow-x-auto rounded-xl border-2 border-[#14121B]/20 bg-[#FAF7F0] p-2.5 font-mono text-[10px] text-[#14121B]">
                  {visitorSnippet}
                </pre>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-bold uppercase text-[#4D4A5E]">
                Recent Corporate Visitors ({visitors.length})
              </span>
              {visitors.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#14121B]/20 bg-[#FAF7F0] p-3 text-xs text-[#635F75]">
                  No corporate visits recorded yet. Paste the 1-line script on your marketing site.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-[#14121B]/10 rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] px-3">
                  {visitors.slice(0, 12).map((v) => (
                    <div key={v.id} className="py-2 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#14121B] truncate">
                          {v.company_name || v.domain || "Corporate Visitor"}
                        </p>
                        <p className="font-mono text-[10px] text-[#4D4A5E] truncate">
                          {v.page_path} {v.country ? `· ${v.country}` : ""}
                        </p>
                      </div>
                      {v.domain && <Badge variant="emerald">{v.domain}</Badge>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* BYOK Key Vault */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFD22B] p-1.5 text-[#14121B]">
                <KeyRound className="h-4 w-4" strokeWidth={2} />
              </span>
              BYOK Encrypted Key Vault (AES-256-GCM)
            </CardTitle>
            <CardDescription>
              Keys stored here take priority in the LLM waterfall and lead enrichment pipeline. Leave blank to keep existing key.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveKeys} className="space-y-4">
              {BYOK_FIELDS.map((field) => {
                const masked = overview?.byok_masked?.[field.key];
                return (
                  <div key={field.key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#14121B]">{field.label}</label>
                      {masked && (
                        <span className="font-mono text-[11px] font-bold text-[#055C42]">
                          Saved: {masked}
                        </span>
                      )}
                    </div>
                    <Input
                      type="password"
                      placeholder={masked ? "Enter new key to replace existing..." : "Paste API key..."}
                      value={keyDrafts[field.key] ?? ""}
                      onChange={(e) =>
                        setKeyDrafts((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                    />
                  </div>
                );
              })}

              <Button type="submit" disabled={savingKeys}>
                {savingKeys ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                Encrypt &amp; Save Keys
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Circuit Breaker & Global Suppression */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>LLM Circuit Breaker Health</CardTitle>
                <Button size="sm" variant="outline" onClick={handleResetCircuits}>
                  <RefreshCw className="h-3.5 w-3.5" /> Reset
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(overview?.llm_health || []).length === 0 ? (
                <p className="text-xs font-medium text-[#4D4A5E]">
                  No LLM API keys configured yet. Add a free Gemini, Groq, or OpenRouter key to activate the waterfall.
                </p>
              ) : (
                (overview?.llm_health || []).map((p: any) => (
                  <div
                    key={p.provider_id}
                    className="flex items-center justify-between rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#14121B]">{p.label}</p>
                      <p className="font-mono text-[11px] text-[#4D4A5E]">{p.model}</p>
                    </div>
                    <Badge variant={p.status === "HEALTHY" ? "emerald" : "rose"}>
                      {p.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FFF0F3] p-1.5 text-[#BE123C]">
                  <Ban className="h-4 w-4" strokeWidth={2} />
                </span>
                Global Suppression List
              </CardTitle>
              <CardDescription>
                Block specific emails or entire domains (e.g. competitor.com) across all campaigns.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddSuppression} className="space-y-2.5">
                <Textarea
                  rows={2}
                  placeholder="do-not-email@acme.com, competitor.io"
                  value={suppressionText}
                  onChange={(e) => setSuppressionText(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={addingSup}>
                  {addingSup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Add to Suppression List"}
                </Button>
              </form>

              <div className="max-h-64 overflow-y-auto divide-y divide-[#14121B]/10 border-t-2 border-[#14121B]/10">
                {(overview?.suppression_list || []).length === 0 ? (
                  <p className="py-4 text-xs font-medium text-[#4D4A5E]">No suppressed emails or domains.</p>
                ) : (
                  (overview?.suppression_list || []).map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-mono font-bold text-[#14121B]">{item.email_or_domain}</p>
                        <p className="text-[11px] text-[#635F75]">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSuppression(item.id)}
                        className="rounded-lg p-1 text-[#635F75] hover:bg-[#FFF0F3] hover:text-[#BE123C] cursor-pointer"
                        aria-label="Remove suppression entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
