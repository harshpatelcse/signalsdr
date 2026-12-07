"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Plus, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

export default function CampaignsPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest<{ campaigns: any[] }>("/api/v1/campaigns"),
      apiRequest<{ profiles: any[] }>("/api/v1/context/profiles"),
    ])
      .then(([cRes, pRes]) => {
        setCampaigns(cRes.campaigns || []);
        const profs = pRes.profiles || [];
        setProfiles(profs);
        if (profs.length > 0) setSelectedProfileId(profs[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProfileId || !newName.trim()) return;
    setCreating(true);
    setError("");
    try {
      const created = await apiRequest<any>("/api/v1/campaigns", {
        method: "POST",
        body: JSON.stringify({
          business_profile_id: selectedProfileId,
          name: newName.trim(),
        }),
      });
      router.push(`/campaigns/${created.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to create campaign.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Outbound Campaigns
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure custom AI prompts, multi-step follow-up timelines, and round-robin subdomain sending.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Create Campaign Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-600" />
            Create Campaign from ICP Blueprint
          </CardTitle>
          <CardDescription>
            Link a business profile &amp; locked ICP to launch a personalized multi-step sequence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profiles.length === 0 && !loading ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-dashed border-slate-200 p-4">
              <p className="text-sm text-slate-600">
                Complete Context Ingestion &amp; ICP Interview first before creating a campaign.
              </p>
              <Button size="sm" asChild>
                <Link href="/onboarding">Start Context Ingestion</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Campaign Name</label>
                <Input
                  required
                  placeholder="Q1 US SaaS Founders Outbound"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Business / ICP Profile</label>
                <select
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.business_summary?.company_name || p.source_urls?.[0] || "Profile"}{" "}
                      {p.is_icp_locked ? "— ICP Locked" : "— Draft"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <Button type="submit" className="w-full" disabled={creating || !selectedProfileId}>
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Campaigns List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {campaigns.map((camp) => (
          <Card key={camp.id} className="hover:border-blue-300 transition-colors">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-blue-600 shrink-0" strokeWidth={1.6} />
                    <h3 className="truncate font-display text-lg font-semibold text-slate-900">
                      {camp.name}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {camp.sequence_steps?.length || 4} steps &middot; {camp.assigned_inbox_ids?.length || 0} assigned inboxes
                  </p>
                </div>
                <Badge
                  variant={
                    camp.status === "ACTIVE"
                      ? "emerald"
                      : camp.status === "PAUSED"
                      ? "amber"
                      : "slate"
                  }
                >
                  {camp.status}
                </Badge>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                <div>
                  <div className="font-display text-lg font-bold text-slate-900">
                    {camp.summary_stats?.total_leads || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Leads</div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900">
                    {camp.summary_stats?.verified_leads || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Verified</div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-slate-900">
                    {camp.summary_stats?.emails_sent || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Sent</div>
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-emerald-600">
                    {camp.summary_stats?.replied_leads || 0}
                  </div>
                  <div className="text-[11px] text-slate-500">Replied</div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/campaigns/${camp.id}`}>
                    Open Prompt Studio &amp; Launch
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
