"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Copy,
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
import { apiRequest, getPublicWebhookUrl } from "@/lib/api";

const PROVIDER_PRESETS: Record<
  string,
  {
    label: string;
    smtp_host: string;
    smtp_port: number;
    imap_host: string;
    imap_port: number;
    default_username?: string;
    send_only?: boolean;
  }
> = {
  brevo: {
    label: "Brevo (300/day Free)",
    smtp_host: "smtp-relay.brevo.com",
    smtp_port: 2525,
    imap_host: "smtp-only",
    imap_port: 993,
    send_only: true,
  },
  resend: {
    label: "Resend (100/day Free)",
    smtp_host: "smtp.resend.com",
    smtp_port: 465,
    imap_host: "smtp-only",
    imap_port: 993,
    default_username: "resend",
    send_only: true,
  },
  google: {
    label: "Gmail (Google / App Pass)",
    smtp_host: "smtp.gmail.com",
    smtp_port: 587,
    imap_host: "imap.gmail.com",
    imap_port: 993,
  },
  microsoft: {
    label: "Microsoft 365 / Outlook",
    smtp_host: "smtp.office365.com",
    smtp_port: 587,
    imap_host: "outlook.office365.com",
    imap_port: 993,
  },
  zoho_in: {
    label: "Zoho India (.in)",
    smtp_host: "smtp.zoho.in",
    smtp_port: 587,
    imap_host: "imap.zoho.in",
    imap_port: 993,
  },
  zoho: {
    label: "Zoho Global (.com)",
    smtp_host: "smtp.zoho.com",
    smtp_port: 587,
    imap_host: "imap.zoho.com",
    imap_port: 993,
  },
  custom: {
    label: "Custom SMTP",
    smtp_host: "mail.yourdomain.com",
    smtp_port: 587,
    imap_host: "mail.yourdomain.com",
    imap_port: 993,
  },
};

export default function InboxesPage() {
  const [selectedProvider, setSelectedProvider] = useState<string>("brevo");
  const [googleOAuthReady, setGoogleOAuthReady] = useState(false);
  const [startingGoogleOAuth, setStartingGoogleOAuth] = useState(false);
  const [msOAuthReady, setMsOAuthReady] = useState(false);
  const [startingMsOAuth, setStartingMsOAuth] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [inboxes, setInboxes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [testingInboxId, setTestingInboxId] = useState<string | null>(null);
  const [testTargetMap, setTestTargetMap] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Form fields
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [senderName, setSenderName] = useState("");
  const [smtpHost, setSmtpHost] = useState("smtp-relay.brevo.com");
  const [smtpPort, setSmtpPort] = useState(2525);
  const [imapHost, setImapHost] = useState("smtp-only");
  const [imapPort, setImapPort] = useState(993);
  const [sendOnly, setSendOnly] = useState(true);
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

    apiRequest<{ configured: boolean }>("/api/v1/inboxes/oauth/microsoft/status")
      .then((res) => setMsOAuthReady(Boolean(res.configured)))
      .catch(() => {});

    apiRequest<{ webhook_path?: string }>("/api/v1/settings/overview")
      .then((res) => {
        if (res?.webhook_path) setWebhookUrl(getPublicWebhookUrl(res.webhook_path));
      })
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

  async function handleConnectWithMicrosoft() {
    setStartingMsOAuth(true);
    setError("");
    try {
      const origin = encodeURIComponent(window.location.origin);
      const res = await apiRequest<{ auth_url: string }>(
        `/api/v1/inboxes/oauth/microsoft/start?frontend_origin=${origin}`
      );
      window.location.href = res.auth_url;
    } catch (err: any) {
      setError(err.message || "Microsoft 365 OAuth start failed.");
      setStartingMsOAuth(false);
    }
  }

  async function handleToggleWarmup(box: any) {
    await apiRequest(`/api/v1/inboxes/${box.id}`, {
      method: "PATCH",
      body: JSON.stringify({ warmup_enabled: !box.warmup_enabled }),
    });
    setFeedback(
      !box.warmup_enabled
        ? `Cross-domain self-warmup enabled for ${box.email} (28-day ramp 5→35/day).`
        : `Self-warmup paused for ${box.email}.`
    );
    await refreshInboxes();
  }

  function applyPreset(key: string) {
    setSelectedProvider(key);
    const p = PROVIDER_PRESETS[key];
    if (!p) return;
    setSmtpHost(p.smtp_host);
    setSmtpPort(p.smtp_port);
    setImapHost(p.imap_host);
    setImapPort(p.imap_port);
    setSendOnly(Boolean(p.send_only));
    setUsername(p.default_username || "");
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
          username: username.trim() || undefined,
          sender_name: senderName || undefined,
          smtp_host: smtpHost,
          smtp_port: Number(smtpPort),
          imap_host: sendOnly ? "smtp-only" : imapHost,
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
      setUsername("");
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
        <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
          Connected Sender Emails
        </h1>
        <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
          Connect one or multiple Gmail or subdomain emails. SignalSDR rotates sending automatically across all active inboxes.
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

      {/* Simple Connect Email Form */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#14EB9B] p-1.5 text-[#14121B]">
                  <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                </span>
                Connect Email Account in 10 Seconds
              </CardTitle>
              <CardDescription className="mt-1">
                Pick your provider, enter your email + App Password, and click Connect.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(PROVIDER_PRESETS).map(([k, cfg]) => {
                const active = selectedProvider === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyPreset(k)}
                    className={`relative rounded-xl border-2 border-[#14121B] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? "text-[#FFD22B]"
                        : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFF7D6]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="inbox-provider-pill"
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        className="absolute inset-0 rounded-[10px] bg-[#14121B]"
                      />
                    )}
                    <span className="relative z-10">{cfg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {selectedProvider === "brevo" && (
            <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-4 text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] space-y-1.5">
              <p className="font-display font-extrabold text-sm">
                Brevo Free SMTP Relay (300 Free Emails/Day · No Gmail 2FA Needed)
              </p>
              <p className="text-[#4D4A5E] font-medium">
                1. Sign up free at{" "}
                <a
                  href="https://app.brevo.com/settings/keys/smtp"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#4B2BFF] underline"
                >
                  Brevo SMTP &amp; API Settings &rarr;
                </a>{" "}
                using <span className="font-mono font-bold text-[#14121B]">harshemailconfirm@gmail.com</span> or your own email.
                <br />
                2. Copy your <strong>SMTP Login</strong> (looks like <span className="font-mono">8a12b3...@smtp-brevo.com</span>) and generate an <strong>SMTP Key</strong> (<span className="font-mono">xsmtpsib-...</span>), then paste both below.
              </p>
            </div>
          )}

          {selectedProvider === "resend" && (
            <div className="rounded-2xl border-2 border-[#14121B] bg-[#E2FCEF] p-4 text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] space-y-1.5">
              <p className="font-display font-extrabold text-sm">
                Resend Free SMTP Relay (100 Emails/Day Free Forever · Best for Custom Domains)
              </p>
              <p className="text-[#055C42] font-medium">
                Verify your domain (e.g. <span className="font-mono font-bold">skillbun.tech</span>) at{" "}
                <a
                  href="https://resend.com/api-keys"
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#14121B] underline"
                >
                  Resend API Keys &rarr;
                </a>
                , keep SMTP Username as <span className="font-mono font-bold">resend</span>, and paste your <span className="font-mono font-bold">re_...</span> API key as the password.
              </p>
            </div>
          )}

          {selectedProvider === "microsoft" && (
            <div className="rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF] p-4 text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] space-y-2">
              {msOAuthReady ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-display font-extrabold text-sm">
                      Connect Microsoft 365 / Outlook via Graph OAuth2
                    </p>
                    <p className="text-[#4D4A5E] mt-0.5 font-medium">
                      Sends directly through Microsoft Graph API &amp; syncs inbox replies without IMAP passwords.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="violet"
                    onClick={handleConnectWithMicrosoft}
                    disabled={startingMsOAuth}
                    className="shrink-0"
                  >
                    {startingMsOAuth ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue with Microsoft 365"}
                  </Button>
                </div>
              ) : (
                <p className="text-[#4D4A5E] font-medium">
                  Enter your Microsoft 365 / Outlook email and App Password below (SMTP <span className="font-mono font-bold">smtp.office365.com:587</span>). Set <span className="font-mono font-bold">MICROSOFT_CLIENT_ID</span> on the API to enable 1-click OAuth2.
                </p>
              )}
            </div>
          )}

          {selectedProvider === "google" && (
            <div className="rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF] p-4 text-xs text-[#14121B] shadow-[3px_3px_0px_#14121B] space-y-3">
              {googleOAuthReady ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-display font-extrabold text-[#14121B] text-sm">
                      Connect Any Normal Google Account in 1 Click
                    </p>
                    <p className="text-[#4D4A5E] mt-0.5 font-medium">
                      Works with any regular @gmail.com account — zero 2FA or App Password setup needed.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="violet"
                    onClick={handleConnectWithGoogle}
                    disabled={startingGoogleOAuth}
                    className="shrink-0"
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
                  <p className="font-bold text-[#14121B]">Using a Normal Gmail Account?</p>
                  <p className="text-[#4D4A5E]">
                    On standard Gmail, Google only lets you create an App Password after enabling{" "}
                    <a
                      href="https://myaccount.google.com/security"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[#4B2BFF] underline"
                    >
                      2-Step Verification
                    </a>{" "}
                    &rarr;{" "}
                    <a
                      href="https://myaccount.google.com/apppasswords"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[#4B2BFF] underline"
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
                <label className="text-xs font-bold text-[#14121B]">Sender Email (From)</label>
                <Input
                  type="email"
                  required
                  placeholder={
                    selectedProvider === "brevo"
                      ? "harshemailconfirm@gmail.com"
                      : selectedProvider === "resend" || selectedProvider === "zoho_in"
                      ? "hello@skillbun.tech"
                      : selectedProvider === "google"
                      ? "you@gmail.com"
                      : "alex@trycompany.com"
                  }
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {(selectedProvider === "brevo" || selectedProvider === "resend" || selectedProvider === "custom") && (
                <div className="md:col-span-4 space-y-1.5">
                  <label className="text-xs font-bold text-[#14121B]">
                    {selectedProvider === "brevo"
                      ? "Brevo SMTP Login"
                      : selectedProvider === "resend"
                      ? "SMTP Username (resend)"
                      : "SMTP Username (if different)"}
                  </label>
                  <Input
                    required={selectedProvider === "brevo" || selectedProvider === "resend"}
                    placeholder={
                      selectedProvider === "brevo"
                        ? "8a12b3...@smtp-brevo.com"
                        : selectedProvider === "resend"
                        ? "resend"
                        : "Leave blank to use email"
                    }
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
              )}

              <div className="md:col-span-4 space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">
                  {selectedProvider === "brevo"
                    ? "Brevo SMTP Key (xsmtpsib-...)"
                    : selectedProvider === "resend"
                    ? "Resend API Key (re_...)"
                    : selectedProvider === "google"
                    ? "16-Char Gmail App Password"
                    : "SMTP / App Password"}
                </label>
                <Input
                  type="password"
                  required
                  placeholder={
                    selectedProvider === "brevo"
                      ? "xsmtpsib-..."
                      : selectedProvider === "resend"
                      ? "re_..."
                      : selectedProvider === "google"
                      ? "abcd efgh ijkl mnop"
                      : "App-specific password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Your Name (Optional)</label>
                <Input
                  placeholder="Harsh Patel"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                />
              </div>
            </div>

            <details className="rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] px-4 py-2.5">
              <summary className="cursor-pointer text-xs font-bold text-[#14121B]">
                Advanced SMTP / IMAP &amp; Sending Limits (auto-filled for {PROVIDER_PRESETS[selectedProvider]?.label || "provider"})
              </summary>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 pb-1">
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">SMTP Host</label>
                  <Input required value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">SMTP Port</label>
                  <Input type="number" required value={smtpPort} onChange={(e) => setSmtpPort(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">IMAP Host (or smtp-only)</label>
                  <Input
                    disabled={sendOnly}
                    value={sendOnly ? "smtp-only" : imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">IMAP Port</label>
                  <Input type="number" disabled={sendOnly} value={imapPort} onChange={(e) => setImapPort(Number(e.target.value))} />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">SMTP Username Override</label>
                  <Input
                    placeholder="Defaults to Sender Email"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
                <div className="md:col-span-3 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">Daily Send Limit</label>
                  <Input type="number" min={1} max={200} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} />
                </div>
                <div className="md:col-span-3 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">Gap (sec)</label>
                  <Input type="number" min={30} max={3600} value={minGapSeconds} onChange={(e) => setMinGapSeconds(Number(e.target.value))} />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-[#4D4A5E]">DKIM Selector</label>
                  <Input value={dkimSelector} onChange={(e) => setDkimSelector(e.target.value)} />
                </div>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-bold text-[#4D4A5E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifyConn}
                    onChange={(e) => setVerifyConn(e.target.checked)}
                  />
                  {sendOnly ? "Verify SMTP login before saving" : "Verify SMTP & IMAP login before saving"}
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-[#4D4A5E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSendOnly(next);
                      setImapHost(next ? "smtp-only" : PROVIDER_PRESETS[selectedProvider]?.imap_host || "imap.gmail.com");
                    }}
                  />
                  Send-Only Relay (skip IMAP)
                </label>
              </div>
              <Button type="submit" disabled={connecting}>
                {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Connect Email"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Send-Only Bounce Webhook Strip */}
      {webhookUrl && (
        <div className="rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#371AD6]">
              Send-Only Relay Bounce &amp; Complaint Webhook (Brevo / Resend)
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-[#14121B]">{webhookUrl}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              navigator.clipboard?.writeText(webhookUrl);
              setFeedback("Copied bounce webhook URL to clipboard.");
            }}
            className="shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Webhook URL
          </Button>
        </div>
      )}

      {/* Connected Inboxes List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {loading ? (
          <p className="text-sm font-medium text-[#4D4A5E]">Loading connected inboxes...</p>
        ) : inboxes.length === 0 ? (
          <Card className="lg:col-span-2">
            <CardContent className="p-8 text-center text-sm font-medium text-[#4D4A5E]">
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
                      <Inbox className="h-4 w-4 text-[#4B2BFF] shrink-0" />
                      <h3 className="truncate font-mono text-sm font-bold text-[#14121B]">
                        {box.email}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#4D4A5E]">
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
                  {box.dns_status?.dns_score !== undefined && (
                    <Badge variant={box.dns_status.dns_score >= 80 ? "emerald" : "amber"}>
                      Shield: {box.dns_status.dns_score}/100
                    </Badge>
                  )}
                  {box.warmup_enabled && (
                    <Badge variant="cobalt">Warmup Day {box.warmup_day || 1}/28</Badge>
                  )}
                </div>

                {box.dns_status?.details && (
                  <details className="rounded-xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-3 text-xs text-[#4D4A5E]">
                    <summary className="cursor-pointer font-bold text-[#14121B]">
                      Inspect DNS Records &amp; Fix Guidance
                    </summary>
                    <div className="mt-2.5 space-y-2 border-t border-[#14121B]/15 pt-2">
                      <div>
                        <span className="font-mono font-bold text-[#14121B]">SPF:</span>{" "}
                        {box.dns_status.details.spf?.note}
                        {box.dns_status.details.spf?.record && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#635F75] break-all">
                            {box.dns_status.details.spf.record}
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="font-mono font-bold text-[#14121B]">DKIM:</span>{" "}
                        {box.dns_status.details.dkim?.note}
                      </div>
                      <div>
                        <span className="font-mono font-bold text-[#14121B]">DMARC:</span>{" "}
                        {box.dns_status.details.dmarc?.note}
                        {box.dns_status.details.dmarc?.record && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#635F75] break-all">
                            {box.dns_status.details.dmarc.record}
                          </p>
                        )}
                      </div>
                    </div>
                  </details>
                )}

                {/* Daily Send Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#4D4A5E]">
                    <span>Daily Send Quota</span>
                    <span className="font-mono font-bold text-[#14121B] tabular-nums">
                      {box.sent_today} / {box.daily_limit} &middot; Bounce {box.bounce_rate_pct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full border border-[#14121B] bg-[#FAF7F0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#4B2BFF]"
                      style={{ width: `${Math.min((box.sent_today / Math.max(box.daily_limit, 1)) * 100, 100)}%` }}
                    />
                  </div>
                </div>

                {/* Live Test Send */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t-2 border-[#14121B]/10">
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
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-[#14121B]/10">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleCheckDns(box.id)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Re-Check DNS
                    </Button>
                    {box.imap_host && box.imap_host !== "smtp-only" && box.imap_host !== "none" ? (
                      <Button size="sm" variant="outline" onClick={() => handleSyncReplies(box.id)}>
                        Sync IMAP Now
                      </Button>
                    ) : (
                      <Badge variant="slate">Send-Only Relay</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleToggleWarmup(box)}>
                      {box.warmup_enabled ? "Pause Warmup" : "Enable Self-Warmup"}
                    </Button>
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
                      className="rounded-lg p-1.5 text-[#635F75] hover:bg-[#FFF0F3] hover:text-[#BE123C] cursor-pointer"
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
