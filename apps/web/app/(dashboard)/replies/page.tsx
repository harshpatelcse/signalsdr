"use client";

import React, { useEffect, useState } from "react";
import { MailCheck, MessageSquareReply } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest } from "@/lib/api";

export default function UnifiedRepliesPage() {
  const [replies, setReplies] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterClass, setFilterClass] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = filterClass ? `?classification=${filterClass}` : "";
    apiRequest<{ replies: any[] }>(`/api/v1/replies${qs}`)
      .then((res) => {
        const list = res.replies || [];
        setReplies(list);
        if (list.length > 0 && !selectedId) {
          setSelectedId(list[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, [filterClass, selectedId]);

  const activeReply = replies.find((r) => r.id === selectedId) || replies[0] || null;

  async function markSentiment(replyId: string, sentiment: string) {
    await apiRequest(`/api/v1/replies/${replyId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_read: true, sentiment }),
    });
    setReplies((prev) =>
      prev.map((r) => (r.id === replyId ? { ...r, is_read: true, sentiment } : r))
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Unified Reply Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Module 6 — All incoming prospect replies across every connected subdomain inbox with auto-stopped follow-up threads.
          </p>
        </div>

        <div className="flex gap-2">
          {["", "REPLY", "OOO", "UNSUBSCRIBE", "BOUNCE"].map((cls) => (
            <button
              key={cls || "ALL"}
              type="button"
              onClick={() => setFilterClass(cls)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                filterClass === cls
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {cls || "All"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading unified replies...</p>
      ) : replies.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-2">
            <MessageSquareReply className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">No prospect replies detected yet</p>
            <p className="text-xs text-slate-500">
              Active subdomain inboxes poll IMAP every 5 minutes via cursor UID sync and automatically stop queued follow-ups on reply.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Reply List */}
          <div className="lg:col-span-5 space-y-2.5">
            {replies.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  activeReply?.id === r.id
                    ? "border-blue-600 bg-blue-50/40"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 truncate">
                    {r.lead_name}
                  </span>
                  <Badge
                    variant={
                      r.classification === "REPLY"
                        ? "emerald"
                        : r.classification === "OOO"
                        ? "amber"
                        : "rose"
                    }
                  >
                    {r.classification}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 truncate">
                  {r.company_name} &middot; {r.campaign_name}
                </p>
                <p className="mt-2 text-xs text-slate-700 line-clamp-2">{r.body_snippet}</p>
              </button>
            ))}
          </div>

          {/* Right Thread Context */}
          {activeReply && (
            <Card className="lg:col-span-7">
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      {activeReply.subject || "(No Subject)"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      From <span className="font-mono">{activeReply.from_email}</span> &rarr;{" "}
                      <span className="font-mono">{activeReply.inbox_email}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="emerald">
                      <MailCheck className="h-3 w-3" />
                      Sequence: {activeReply.sequence_status}
                    </Badge>
                  </div>
                </div>

                {/* Sentiment Tags */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Tag Sentiment:</span>
                  {["INTERESTED", "QUESTION", "REFERRAL", "NOT_INTERESTED"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => markSentiment(activeReply.id, tag)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                        activeReply.sentiment === tag
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {/* Outbound Thread History */}
                <div className="space-y-3">
                  {(activeReply.thread || []).map((t: any) => (
                    <div
                      key={t.step_number}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono font-semibold">
                          Outbound Step {t.step_number}
                        </span>
                        <Badge variant={t.status === "CANCELLED" ? "rose" : "slate"}>
                          {t.status}
                        </Badge>
                      </div>
                      <p className="text-xs font-semibold text-slate-800">{t.subject}</p>
                      <p className="text-xs text-slate-600 whitespace-pre-wrap">{t.body_text}</p>
                    </div>
                  ))}

                  {/* Prospect Reply */}
                  <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-800">
                        Prospect Reply ({activeReply.from_email})
                      </span>
                      <span className="font-mono text-slate-400">
                        {new Date(activeReply.received_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 whitespace-pre-wrap">
                      {activeReply.body_snippet}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
