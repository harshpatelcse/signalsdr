"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Inbox, MailCheck, MessageSquareReply, Send, Sparkles, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";

export default function DashboardOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [inboxes, setInboxes] = useState<any[]>([]);
  const [replies, setReplies] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ profiles: any[] }>("/api/v1/context/profiles").catch(() => ({ profiles: [] })),
      apiRequest<{ campaigns: any[] }>("/api/v1/campaigns").catch(() => ({ campaigns: [] })),
      apiRequest<{ inboxes: any[] }>("/api/v1/inboxes").catch(() => ({ inboxes: [] })),
      apiRequest<{ replies: any[] }>("/api/v1/replies").catch(() => ({ replies: [] })),
    ]).then(([p, c, i, r]) => {
      setProfiles(p.profiles || []);
      setCampaigns(c.campaigns || []);
      setInboxes(i.inboxes || []);
      setReplies(r.replies || []);
      setLoading(false);
    });
  }, []);

  const totalLeads = campaigns.reduce((acc, c) => acc + (c.summary_stats?.total_leads || 0), 0);
  const verifiedLeads = campaigns.reduce((acc, c) => acc + (c.summary_stats?.verified_leads || 0), 0);
  const emailsSent = campaigns.reduce((acc, c) => acc + (c.summary_stats?.emails_sent || 0), 0);
  const totalReplies = replies.filter((r) => r.classification === "REPLY").length;
  const lockedIcps = profiles.filter((p) => p.is_icp_locked).length;

  const setupSteps = [
    {
      done: lockedIcps > 0,
      label: "Ingest business context & lock ICP Blueprint",
      href: "/onboarding",
      cta: "Open Onboarding",
    },
    {
      done: inboxes.length > 0,
      label: "Connect subdomain SMTP/IMAP inbox & verify SPF/DKIM/DMARC",
      href: "/inboxes",
      cta: "Connect Inbox",
    },
    {
      done: totalLeads > 0,
      label: "Discover or import CSV leads with MX/SMTP verification",
      href: "/leads",
      cta: "Manage Leads",
    },
    {
      done: campaigns.some((c) => c.status === "ACTIVE"),
      label: "Customize AI prompt, preview drafts & launch sequence",
      href: "/campaigns",
      cta: "Open Campaigns",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor autonomous outbound campaigns, subdomain deliverability, and live prospect replies.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" asChild>
            <Link href="/inboxes">Connect Inbox</Link>
          </Button>
          <Button asChild>
            <Link href="/onboarding">
              New ICP Flow
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Active Campaigns", value: campaigns.filter((c) => c.status === "ACTIVE").length, sub: `${campaigns.length} total campaigns`, icon: Send },
          { label: "Verified Leads", value: verifiedLeads, sub: `${totalLeads} total leads`, icon: Users },
          { label: "Emails Sent", value: emailsSent, sub: `${inboxes.length} subdomain inboxes`, icon: MailCheck },
          { label: "Prospect Replies", value: totalReplies, sub: "Auto-stopped sequences", icon: MessageSquareReply },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {kpi.label}
                  </span>
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                    <Icon className="h-4 w-4" strokeWidth={1.6} />
                  </div>
                </div>
                <div className="mt-3 font-display text-3xl font-bold text-slate-900">
                  {loading ? "—" : kpi.value}
                </div>
                <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Launch Checklist */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" strokeWidth={1.6} />
              Zero-to-Campaign Checklist
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {setupSteps.map((step) => (
              <div
                key={step.label}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 ${step.done ? "text-emerald-500" : "text-slate-300"}`}
                    strokeWidth={1.75}
                  />
                  <span className={`text-sm ${step.done ? "text-slate-700 font-medium" : "text-slate-800"}`}>
                    {step.label}
                  </span>
                </div>
                <Link
                  href={step.href}
                  className="shrink-0 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  {step.cta} &rarr;
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Subdomain Health & Recent Replies */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-blue-600" strokeWidth={1.6} />
                Connected Subdomain Inboxes
              </span>
              <Link href="/inboxes" className="text-xs font-semibold text-blue-600 hover:underline">
                Manage
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inboxes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">No subdomain inboxes connected yet</p>
                <p className="text-xs text-slate-500">
                  Connect secondary domains (e.g. alex@trycompany.com) with instant SPF/DKIM/DMARC verification.
                </p>
                <Button size="sm" asChild className="mt-2">
                  <Link href="/inboxes">Connect First Inbox</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {inboxes.slice(0, 4).map((box) => (
                  <div
                    key={box.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-slate-900">
                        {box.email}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Sent today: {box.sent_today} / {box.daily_limit} &middot; Bounce {box.bounce_rate_pct}%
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
