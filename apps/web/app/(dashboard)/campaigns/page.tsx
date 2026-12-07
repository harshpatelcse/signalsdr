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
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
            Outbound Campaigns
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Configure custom AI prompts, multi-step follow-up timelines, and round-robin subdomain sending.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] px-4 py-3 text-sm font-bold text-[#9F1239]">
          {error}
        </div>
      )}

      {/* Create Campaign Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="inline-flex rounded-lg border-2 border-[#14121B] bg-[#FF4D24] p-1.5 text-[#14121B]">
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </span>
            Create Campaign from ICP Blueprint
          </CardTitle>
          <CardDescription>
            Link a business profile &amp; locked ICP to launch a personalized multi-step sequence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profiles.length === 0 && !loading ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-[#14121B]/30 bg-[#FAF7F0] p-4">
              <p className="text-sm font-medium text-[#4D4A5E]">
                Complete Context Ingestion &amp; ICP Interview first before creating a campaign.
              </p>
              <Button size="sm" asChild>
                <Link href="/onboarding">Start Context Ingestion</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Campaign Name</label>
                <Input
                  required
                  placeholder="Q1 US SaaS Founders Outbound"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="md:col-span-5 space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Business / ICP Profile</label>
                <select
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border-2 border-[#14121B]/80 bg-white px-3 text-sm font-medium text-[#14121B]"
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
          <Card key={camp.id} className="hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#4B2BFF] transition-all">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex rounded-lg border border-[#14121B] bg-[#EDE9FF] p-1.5 text-[#4B2BFF] shrink-0">
                      <Send className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                    <h3 className="truncate font-display text-lg font-extrabold text-[#14121B]">
                      {camp.name}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#4D4A5E]">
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

              <div className="grid grid-cols-4 gap-2 rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-3 text-center">
                <div>
                  <div className="font-display text-lg font-extrabold text-[#14121B] tabular-nums">
                    {camp.summary_stats?.total_leads || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-[#4D4A5E]">Leads</div>
                </div>
                <div>
                  <div className="font-display text-lg font-extrabold text-[#14121B] tabular-nums">
                    {camp.summary_stats?.verified_leads || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-[#4D4A5E]">Verified</div>
                </div>
                <div>
                  <div className="font-display text-lg font-extrabold text-[#14121B] tabular-nums">
                    {camp.summary_stats?.emails_sent || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-[#4D4A5E]">Sent</div>
                </div>
                <div>
                  <div className="font-display text-lg font-extrabold text-[#055C42] tabular-nums">
                    {camp.summary_stats?.replied_leads || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-[#4D4A5E]">Replied</div>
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
