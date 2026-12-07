"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Inbox,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

const PROVIDER_PRESETS: Record<
  string,
  { label: string; smtp_host: string; smtp_port: number; imap_host: string; imap_port: number }
> = {
  google: { label: "Gmail (Google / App Pass)", smtp_host: "smtp.gmail.com", smtp_port: 587, imap_host: "imap.gmail.com", imap_port: 993 },
  zoho: { label: "Zoho Mail", smtp_host: "smtp.zoho.com", smtp_port: 587, imap_host: "imap.zoho.com", imap_port: 993 },
  outlook: { label: "Outlook / M365", smtp_host: "smtp.office365.com", smtp_port: 587, imap_host: "outlook.office365.com", imap_port: 993 },
  custom: { label: "Custom Domain SMTP", smtp_host: "mail.yourdomain.com", smtp_port: 587, imap_host: "mail.yourdomain.com", imap_port: 993 },
};

export default function InboxesPage() {
  const [selectedProvider, setSelectedProvider] = useState<string>("google");
  const [googleOAuthReady, setGoogleOAuthReady] = useState(false);
  const [startingGoogleOAuth, setStartingGoogleOAuth] = useState(false);
  const [inboxes, setInboxes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [testingInboxId, setTestingInboxId] = useState<string | null>(null);
  const [testTargetMap, setTestTargetMap] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Form fields
  const [email, setEmail] = useState("");
  const [senderName, setSenderName] = useState("");
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(587);
  const [imapHost, setImapHost] = useState("imap.gmail.com");
  const [imapPort, setImapPort] = useState(993);
  const [password, setPassword] = useState("");
  const [dailyLimit, setDailyLimit] = useState(30);
  const [minGapSeconds, setMinGapSeconds] = useState(300);
  const [dkimSelector, setDkimSelector] = useState("default");
  const [verifyConn, setVerifyConn] = useState(true);

  async function refreshInboxes() {
    const res = await apiRequest<{ inboxes: any[] }>("/api/v1/inboxes");
    setInboxes(res.inboxes || []);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthErr = params.get("oauth_error");
    if (connected) {
      setFeedback(`Connected ${connected} via Google 1-Click OAuth! Ready to send & track replies.`);
    } else if (oauthErr) {
      setError(`Google connection cancelled or failed: ${oauthErr}`);
    }

    apiRequest<{ configured: boolean }>("/api/v1/inboxes/oauth/google/status")
      .then((res) => setGoogleOAuthReady(Boolean(res.configured)))
      .catch(() => {});

    refreshInboxes().finally(() => setLoading(false));
  }, []);

  async function handleConnectWithGoogle() {
    setStartingGoogleOAuth(true);
    setError("");
    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await apiRequest<{ auth_url: string }>(
        `/api/v1/inboxes/oauth/google/start?frontend_origin=${origin}`
      );
      window.location.href = res.auth_url;
    } catch (err: any) {
      setError(err.message || "Google OAuth start failed.");
      setStartingGoogleOAuth(false);
    }
  }

  function applyPreset(key: string) {
    setSelectedProvider(key);
    const p = PROVIDER_PRESETS[key];
    if (!p) return;
    setSmtpHost(p.smtp_host);
    setSmtpPort(p.smtp_port);
    setImapHost(p.imap_host);
    setImapPort(p.imap_port);
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setConnecting(true);
    setError("");
    setFeedback("");
    try {
      await apiRequest("/api/v1/inboxes/connect", {
        method: "POST",
        body: JSON.stringify({
          email,
          sender_name: senderName || undefined,
          smtp_host: smtpHost,
          smtp_port: Number(smtpPort),
          imap_host: imapHost,
          imap_port: Number(imapPort),
          password,
          daily_limit: Number(dailyLimit),
          min_gap_seconds: Number(minGapSeconds),
          dkim_selector: dkimSelector || "default",
          verify_connection: verifyConn,
        }),
      });
      setFeedback(`Connected ${email} with AES-256-GCM credential vault & automated DNS check.`);
      setEmail("");
      setPassword("");
      await refreshInboxes();
    } catch (err: any) {
      setError(err.message || "Failed to connect inbox.");
    } finally {
      setConnecting(false);
    }
  }

  async function handleCheckDns(id: string) {
    setError("");
    try {
      await apiRequest(`/api/v1/inboxes/${id}/check-dns`, { method: "POST" });
      setFeedback("DNS health re-verified (SPF / DKIM / DMARC).");
      await refreshInboxes();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSyncReplies(id: string) {
    setError("");
    try {
      const res = await apiRequest<any>(`/api/v1/inboxes/${id}/sync-replies`, { method: "POST" });
      setFeedback(`IMAP cursor sync complete: fetched ${res.fetched} new emails, matched ${res.matched} prospect events.`);
      await refreshInboxes();
    } catch (err: any) {
      setError(err.message || "IMAP sync failed.");
    }
  }

  async function handleTogglePause(box: any) {
    const next = box.health_status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await apiRequest(`/api/v1/inboxes/${box.id}`, {
      method: "PATCH",
      body: JSON.stringify({ health_status: next }),
    });
    await refreshInboxes();
  }

  async function handleDelete(id: string) {
    await apiRequest(`/api/v1/inboxes/${id}`, { method: "DELETE" });
    await refreshInboxes();
  }

  async function handleTestSend(id: string) {
    const toEmail = (testTargetMap[id] || "").trim();
    if (!toEmail) {
      setError("Enter a recipient email address to send a test message.");
      return;
    }
    setTestingInboxId(id);
    setError("");
    setFeedback("");
    try {
      const res = await apiRequest<any>(`/api/v1/inboxes/${id}/test-send`, {
        method: "POST",
        body: JSON.stringify({ to_email: toEmail }),
      });
      setFeedback(`Test email sent from ${res.inbox_email} to ${res.to_email} (Message-ID: ${res.message_id}).`);
    } catch (err: any) {
      setError(err.message || "SMTP test send failed.");
    } finally {
      setTestingInboxId(null);
    }
  }

  function dnsBadge(label: string, status: string) {
    const s = (status || "UNKNOWN").toUpperCase();
    const variant = s === "PASS" ? "emerald" : s === "WARNING" ? "amber" : s === "FAIL" ? "rose" : "slate";
    return (
      <Badge variant={variant}>
        {label}: {s}
      </Badge>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Connected Sender Emails
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Connect one or multiple Gmail or subdomain emails. SignalSDR rotates sending automatically across all active inboxes.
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

      {/* Simple Connect Email Form */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Connect Email Account in 10 Seconds
              </CardTitle>
              <CardDescription>
                Pick your provider, enter your email + App Password, and click Connect.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(PROVIDER_PRESETS).map(([k, cfg]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => applyPreset(k)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selectedProvider === k
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {selectedProvider === "google" && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700 space-y-3">
              {googleOAuthReady ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-blue-950 text-sm">
                      Connect Any Normal Google Account in 1 Click
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Works with any regular @gmail.com account — zero 2FA or App Password setup needed.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={handleConnectWithGoogle}
                    disabled={startingGoogleOAuth}
                    className="shrink-0 bg-blue-600 hover:bg-blue-700"
                  >
                    {startingGoogleOAuth ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Continue with Google (No App Password)"
                    )}
                  </Button>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-semibold text-blue-900">Using a Normal Gmail Account?</p>
                  <p>
                    On standard Gmail, Google only lets you create an App Password after enabling{" "}
                    <a
                      href="https://myaccount.google.com/security"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-blue-700 underline"
                    >
                      2-Step Verification
                    </a>{" "}
                    &rarr;{" "}
                    <a
                      href="https://myaccount.google.com/apppasswords"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-blue-700 underline"
                    >
                      App Passwords
                    </a>{" "}
                    (or ask admin to set Google OAuth Client credentials on the API server for 1-click sign-in).
                  </p>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleConnect} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Email Address</label>
                <Input
                  type="email"
                  required
                  placeholder={selectedProvider === "google" ? "you@gmail.com" : "alex@trycompany.com"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">
                  {selectedProvider === "google" ? "16-Char Gmail App Password" : "SMTP / App Password"}
                </label>
                <Input
                  type="password"
                  required
                  placeholder={selectedProvider === "google" ? "abcd efgh ijkl mnop" : "App-specific password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Your Name (Optional)</label>
                <Input
                  placeholder="Harsh Patel"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                />
              </div>
            </div>

            <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5">
              <summary className="cursor-pointer text-xs font-medium text-slate-700">
                Advanced SMTP / IMAP &amp; Sending Limits (auto-filled for {PROVIDER_PRESETS[selectedProvider]?.label || "provider"})
              </summary>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 pb-1">
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-slate-700">SMTP Host</label>
                  <Input required value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-700">SMTP Port</label>
                  <Input type="number" required value={smtpPort} onChange={(e) => setSmtpPort(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-slate-700">IMAP Host</label>
                  <Input required value={imapHost} onChange={(e) => setImapHost(e.target.value)} />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-700">IMAP Port</label>
                  <Input type="number" required value={imapPort} onChange={(e) => setImapPort(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-slate-700">Daily Send Limit</label>
                  <Input type="number" min={1} max={200} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-slate-700">Gap Between Emails (sec)</label>
                  <Input type="number" min={30} max={3600} value={minGapSeconds} onChange={(e) => setMinGapSeconds(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-medium text-slate-700">DKIM Selector</label>
                  <Input value={dkimSelector} onChange={(e) => setDkimSelector(e.target.value)} />
                </div>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyConn}
                  onChange={(e) => setVerifyConn(e.target.checked)}
                />
                Verify SMTP &amp; IMAP login before saving
              </label>
              <Button type="submit" disabled={connecting}>
                {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect Email"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Connected Inboxes List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {loading ? (
          <p className="text-sm text-slate-500">Loading connected inboxes...</p>
        ) : inboxes.length === 0 ? (
          <Card className="lg:col-span-2">
            <CardContent className="p-8 text-center text-sm text-slate-500">
              No subdomain inboxes connected yet. Add one above to run SPF/DKIM/DMARC verification.
            </CardContent>
          </Card>
        ) : (
          inboxes.map((box) => (
            <Card key={box.id}>
              <CardContent className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Inbox className="h-4 w-4 text-blue-600 shrink-0" />
                      <h3 className="truncate font-mono text-sm font-semibold text-slate-900">
                        {box.email}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {box.sender_name} &middot; {box.smtp_host}:{box.smtp_port}
                    </p>
                  </div>
                  <Badge variant={box.health_status === "ACTIVE" ? "emerald" : "amber"}>
                    {box.health_status}
                  </Badge>
                </div>

                {/* DNS Badges */}
                <div className="flex flex-wrap gap-2">
                  {dnsBadge("SPF", box.dns_status?.spf)}
                  {dnsBadge("DKIM", box.dns_status?.dkim)}
                  {dnsBadge("DMARC", box.dns_status?.dmarc)}
                </div>

                {box.dns_status?.details && (
                  <details className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-600">
                    <summary className="cursor-pointer font-semibold text-slate-800">
                      Inspect DNS Records &amp; Fix Guidance
                    </summary>
                    <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-700">SPF:</span>{" "}
                        {box.dns_status.details.spf?.note}
                        {box.dns_status.details.spf?.record && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 break-all">
                            {box.dns_status.details.spf.record}
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="font-mono font-semibold text-slate-700">DKIM:</span>{" "}
                        {box.dns_status.details.dkim?.note}
                      </div>
                      <div>
                        <span className="font-mono font-semibold text-slate-700">DMARC:</span>{" "}
                        {box.dns_status.details.dmarc?.note}
                        {box.dns_status.details.dmarc?.record && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 break-all">
                            {box.dns_status.details.dmarc.record}
                          </p>
                        )}
                      </div>
                    </div>
                  </details>
                )}

                {/* Daily Send Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Daily Send Quota</span>
                    <span className="font-mono font-semibold">
                      {box.sent_today} / {box.daily_limit} &middot; Bounce {box.bounce_rate_pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${Math.min((box.sent_today / Math.max(box.daily_limit, 1)) * 100, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Live Test Send */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                  <Input
                    type="email"
                    placeholder="Send test email to verify SMTP delivery..."
                    value={testTargetMap[box.id] || ""}
                    onChange={(e) =>
                      setTestTargetMap((prev) => ({ ...prev, [box.id]: e.target.value }))
                    }
                    className="h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleTestSend(box.id)}
                    disabled={testingInboxId === box.id}
                    className="shrink-0"
                  >
                    {testingInboxId === box.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send Test
                  </Button>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleCheckDns(box.id)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Re-Check DNS
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleSyncReplies(box.id)}>
                      Sync IMAP Now
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => handleTogglePause(box)}>
                      {box.health_status === "ACTIVE" ? (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" /> Resume
                        </>
                      )}
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDelete(box.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      aria-label="Delete inbox"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
