"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CopySnippet } from "@/components/marketing/copy-snippet";
import { apiRequest } from "@/lib/api";

const RELAY_PRESETS: Record<
  string,
  {
    label: string;
    smtpHost: string;
    smtpPort: number;
    imapHost: string;
    spfInclude: string;
    defaultSelector: string;
    note: string;
  }
> = {
  brevo: {
    label: "Brevo (300/day Free)",
    smtpHost: "smtp-relay.brevo.com",
    smtpPort: 587,
    imapHost: "smtp-only",
    spfInclude: "include:spf.brevo.com",
    defaultSelector: "mail",
    note: "Send-only SMTP relay (300 free emails/day). No Gmail App Password needed.",
  },
  resend: {
    label: "Resend (100/day Free)",
    smtpHost: "smtp.resend.com",
    smtpPort: 465,
    imapHost: "smtp-only",
    spfInclude: "include:_spf.resend.com",
    defaultSelector: "resend",
    note: "Send-only SMTP relay (100 free emails/day) with username 'resend' and your API key.",
  },
  google: {
    label: "Gmail / Google OAuth",
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    imapHost: "imap.gmail.com",
    spfInclude: "include:_spf.google.com",
    defaultSelector: "google",
    note: "Supports 1-Click Google OAuth (REST API send + reply sync) or SMTP + App Password.",
  },
  zoho: {
    label: "Zoho Mail (.in / .com)",
    smtpHost: "smtp.zoho.com",
    smtpPort: 587,
    imapHost: "imap.zoho.com",
    spfInclude: "include:zoho.com",
    defaultSelector: "zoho",
    note: "Full SMTP + IMAP (993) reply detection across Zoho India (.in) and Global (.com).",
  },
  custom: {
    label: "Custom SMTP / Subdomain",
    smtpHost: "mail.tryacme.com",
    smtpPort: 587,
    imapHost: "mail.tryacme.com",
    spfInclude: "mx",
    defaultSelector: "default",
    note: "Works with any standard STARTTLS/TLS SMTP & IMAP mailbox.",
  },
};

export function DnsCheckerBuilder() {
  const [domain, setDomain] = useState("tryacme.com");
  const [presetKey, setPresetKey] = useState("brevo");
  const [selector, setSelector] = useState("mail");
  const [dmarcPolicy, setDmarcPolicy] = useState<"quarantine" | "reject">("quarantine");
  const [liveChecking, setLiveChecking] = useState(false);
  const [liveReport, setLiveReport] = useState<any | null>(null);
  const [liveError, setLiveError] = useState("");

  async function runLiveDnsCheck() {
    setLiveChecking(true);
    setLiveError("");
    try {
      const data = await apiRequest(
        `/api/v1/inboxes/public/dns-check?domain=${encodeURIComponent(cleanDomain)}&selector=${encodeURIComponent(cleanSelector)}`
      );
      setLiveReport(data);
    } catch (err: any) {
      setLiveError(err.message || "Could not run live DNS lookup.");
    } finally {
      setLiveChecking(false);
    }
  }

  const preset = RELAY_PRESETS[presetKey];
  const cleanDomain = domain.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || "tryacme.com";
  const cleanSelector = selector.trim() || preset.defaultSelector;

  function selectPreset(key: string) {
    setPresetKey(key);
    setSelector(RELAY_PRESETS[key].defaultSelector);
  }

  const generatedZone = useMemo(() => {
    return [
      `; Recommended DNS TXT records for ${cleanDomain} (${preset.label})`,
      `; Checked automatically by SignalSDR dns_checker.py`,
      ``,
      `; 1. SPF (Keep exactly ONE v=spf1 record on root/subdomain)`,
      `${cleanDomain}.           IN TXT  "v=spf1 ${preset.spfInclude} ~all"`,
      ``,
      `; 2. DKIM (Paste public key from ${preset.label} dashboard)`,
      `${cleanSelector}._domainkey.${cleanDomain}. IN TXT "v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A..."`,
      ``,
      `; 3. DMARC (Use p=quarantine or p=reject for PASS status)`,
      `_dmarc.${cleanDomain}.    IN TXT  "v=DMARC1; p=${dmarcPolicy}; pct=100; rua=mailto:dmarc@${cleanDomain}"`,
    ].join("\n");
  }, [cleanDomain, cleanSelector, dmarcPolicy, preset]);

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-[#14121B]/10 pb-6">
            <div>
              <Badge variant="emerald">
                <ShieldCheck className="h-3 w-3" />
                INTERACTIVE SPF · DKIM · DMARC BUILDER
              </Badge>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-[#14121B]">
                Preview &amp; Generate Passing Subdomain DNS Records
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={runLiveDnsCheck} disabled={liveChecking}>
                {liveChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Run Live DNS Check
              </Button>
              <Button asChild>
                <Link href="/inboxes">
                  Open Workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="dns-domain" className="text-xs font-bold text-[#14121B]">
                  Outbound Subdomain / Lookalike Domain
                </label>
                <Input
                  id="dns-domain"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="tryacme.com"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[#14121B]">Select Sender Provider Preset</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(RELAY_PRESETS).map(([k, cfg]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => selectPreset(k)}
                      className={`rounded-xl border-2 border-[#14121B] px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        presetKey === k
                          ? "bg-[#14121B] text-[#FFD22B] shadow-[2px_2px_0px_#14EB9B]"
                          : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFF7D6]"
                      }`}
                    >
                      {cfg.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="dns-selector" className="text-xs font-bold text-[#14121B]">
                    DKIM Selector
                  </label>
                  <Input
                    id="dns-selector"
                    value={selector}
                    onChange={(e) => setSelector(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="dns-dmarc" className="text-xs font-bold text-[#14121B]">
                    DMARC Policy
                  </label>
                  <select
                    id="dns-dmarc"
                    value={dmarcPolicy}
                    onChange={(e) => setDmarcPolicy(e.target.value as "quarantine" | "reject")}
                    className="flex h-10 w-full rounded-xl border-2 border-[#14121B]/80 bg-white px-3 text-sm font-bold text-[#14121B]"
                  >
                    <option value="quarantine">p=quarantine (PASS)</option>
                    <option value="reject">p=reject (PASS Strict)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-4 text-xs space-y-2">
                <p className="font-bold text-[#14121B]">
                  SMTP: <span className="font-mono">{preset.smtpHost}:{preset.smtpPort}</span> · IMAP:{" "}
                  <span className="font-mono">{preset.imapHost}</span>
                </p>
                <p className="text-[#4D4A5E]">{preset.note}</p>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <CopySnippet
                label={`DNS TXT Zone · ${cleanDomain}`}
                language="dns"
                content={generatedZone}
              />

              {liveError && (
                <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-3 py-2 text-xs font-bold text-[#9F1239]">
                  {liveError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: "SPF Check",
                    status: liveReport?.spf || "TEMPLATE",
                    desc: liveReport?.details?.spf?.note || "Single v=spf1 with ~all/-all",
                  },
                  {
                    label: "DKIM Check",
                    status: liveReport?.dkim || "TEMPLATE",
                    desc: liveReport?.details?.dkim?.note || `Selector '${cleanSelector}' TXT`,
                  },
                  {
                    label: "DMARC Check",
                    status: liveReport?.dmarc || "TEMPLATE",
                    desc: liveReport?.details?.dmarc?.note || `Enforced p=${dmarcPolicy}`,
                  },
                ].map((badge) => {
                  const isPass = badge.status === "PASS";
                  const isFail = badge.status === "FAIL";
                  return (
                    <div
                      key={badge.label}
                      className={`rounded-2xl border-2 border-[#14121B] p-3.5 text-xs space-y-1 ${
                        isFail ? "bg-[#FFF0F3]" : isPass ? "bg-[#E2FCEF]" : "bg-[#FAF7F0]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#14121B]">{badge.label}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-extrabold ${
                            isFail ? "text-[#9F1239]" : isPass ? "text-[#055C42]" : "text-[#4D4A5E]"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {badge.status}
                        </span>
                      </div>
                      <p className="text-[#4D4A5E] line-clamp-2">{badge.desc}</p>
                    </div>
                  );
                })}
              </div>

              {liveReport?.advanced && (
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[#14121B]">
                      DNS Shield v2 · Advanced Posture
                    </span>
                    <Badge variant={liveReport.dns_score >= 80 ? "emerald" : "amber"}>
                      Score: {liveReport.dns_score}/100 · SPF Lookups: {liveReport.details?.spf?.lookups ?? 0}/10
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge variant={liveReport.advanced.mta_sts?.status === "PASS" ? "emerald" : "slate"}>
                      MTA-STS: {liveReport.advanced.mta_sts?.status}
                    </Badge>
                    <Badge variant={liveReport.advanced.tls_rpt?.status === "PASS" ? "emerald" : "slate"}>
                      TLS-RPT: {liveReport.advanced.tls_rpt?.status}
                    </Badge>
                    <Badge variant={liveReport.advanced.bimi?.status === "PASS" ? "emerald" : "slate"}>
                      BIMI: {liveReport.advanced.bimi?.status}
                    </Badge>
                    <Badge variant={liveReport.advanced.dnsbl?.listed ? "rose" : "emerald"}>
                      Spamhaus DBL: {liveReport.advanced.dnsbl?.status}
                    </Badge>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
