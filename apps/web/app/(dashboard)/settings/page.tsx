"use client";

import React, { useEffect, useState } from "react";
import { Ban, CheckCircle2, KeyRound, Loader2, RefreshCw, Shield, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api";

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
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function loadOverview() {
    const res = await apiRequest<any>("/api/v1/settings/overview");
    setOverview(res);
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Settings, BYOK Vault &amp; Global Suppression
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Bring your own encrypted LLM/Lead API keys, inspect multi-provider circuit breakers, and enforce workspace-wide opt-outs.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* BYOK Key Vault */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-600" />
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
                      <label className="text-xs font-medium text-slate-700">{field.label}</label>
                      {masked && (
                        <span className="font-mono text-[11px] text-emerald-600">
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
                <p className="text-xs text-slate-500">
                  No LLM API keys configured yet. Add a free Gemini, Groq, or OpenRouter key to activate the waterfall.
                </p>
              ) : (
                (overview?.llm_health || []).map((p: any) => (
                  <div
                    key={p.provider_id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{p.label}</p>
                      <p className="font-mono text-[11px] text-slate-500">{p.model}</p>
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
                <Ban className="h-4 w-4 text-red-500" />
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

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
                {(overview?.suppression_list || []).length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No suppressed emails or domains.</p>
                ) : (
                  (overview?.suppression_list || []).map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-slate-800">{item.email_or_domain}</p>
                        <p className="text-[11px] text-slate-400">{item.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSuppression(item.id)}
                        className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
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
