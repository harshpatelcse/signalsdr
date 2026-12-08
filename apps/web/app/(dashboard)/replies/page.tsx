"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, MailCheck, MessageSquareReply, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api";

export default function UnifiedRepliesPage() {
  const [replies, setReplies] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterClass, setFilterClass] = useState("");
  const [loading, setLoading] = useState(true);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [draftingReply, setDraftingReply] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState("");
  const [replyError, setReplyError] = useState("");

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

  async function handleAiDraftReply(reply: any) {
    setDraftingReply(true);
    setReplyError("");
    setReplyFeedback("");
    try {
      const res = await apiRequest<{ subject: string; body_text: string }>(
        `/api/v1/replies/${reply.id}/ai-draft`,
        { method: "POST", preferDirect: true }
      );
      setReplySubject(res.subject);
      setReplyBody(res.body_text);
      setReplyFeedback("AI drafted a contextual response. Edit if needed and click Send Reply.");
    } catch (err: any) {
      setReplyError(err.message || "AI reply draft failed.");
    } finally {
      setDraftingReply(false);
    }
  }

  async function handleSendThreadReply(reply: any) {
    if (!replyBody.trim()) return;
    setSendingReply(true);
    setReplyError("");
    setReplyFeedback("");
    try {
      const subj = replySubject.trim() || `Re: ${reply.subject || "Follow-up"}`;
      const res = await apiRequest<{ to_email: string; message_id: string }>(
        `/api/v1/replies/${reply.id}/send`,
        {
          method: "POST",
          body: JSON.stringify({ subject: subj, body_text: replyBody.trim() }),
        }
      );
      setReplyFeedback(`Reply sent to ${res.to_email} in-thread (${res.message_id}).`);
      setReplyBody("");
    } catch (err: any) {
      setReplyError(err.message || "Failed to send reply.");
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14121B]">
            Unified Reply Inbox
          </h1>
          <p className="mt-1 text-sm font-medium text-[#4D4A5E]">
            Module 6 — All incoming prospect replies across every connected subdomain inbox with auto-stopped follow-up threads.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {["", "REPLY", "OOO", "UNSUBSCRIBE", "BOUNCE"].map((cls) => {
            const active = filterClass === cls;
            return (
              <button
                key={cls || "ALL"}
                type="button"
                onClick={() => setFilterClass(cls)}
                className={`relative rounded-xl border-2 border-[#14121B] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "text-[#FFD22B]"
                    : "bg-white text-[#14121B] hover:bg-[#FFF7D6]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="replies-filter-pill"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-[10px] bg-[#14121B]"
                  />
                )}
                <span className="relative z-10">{cls || "All"}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p className="text-sm font-medium text-[#4D4A5E]">Loading unified replies...</p>
      ) : replies.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-2.5">
            <MessageSquareReply className="mx-auto h-9 w-9 text-[#4B2BFF]" />
            <p className="text-sm font-bold text-[#14121B]">No prospect replies detected yet</p>
            <p className="text-xs font-medium text-[#4D4A5E]">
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
                onClick={() => {
                  setSelectedId(r.id);
                  setReplySubject(r.subject?.toLowerCase().startsWith("re:") ? r.subject : `Re: ${r.subject || "Follow-up"}`);
                  setReplyBody("");
                  setReplyFeedback("");
                  setReplyError("");
                }}
                className={`w-full text-left rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                  activeReply?.id === r.id
                    ? "border-[#14121B] bg-[#FFF7D6] shadow-[4px_4px_0px_#14121B]"
                    : "border-[#14121B]/25 bg-white hover:border-[#14121B] hover:bg-[#FAF7F0]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#14121B] truncate">
                    {r.lead_name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {r.intent_label && r.intent_label !== r.classification && (
                      <Badge variant="cobalt">{r.intent_label}</Badge>
                    )}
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
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#4D4A5E] truncate">
                  {r.company_name} &middot; {r.campaign_name}
                </p>
                <p className="mt-2 text-xs text-[#14121B] line-clamp-2">{r.body_snippet}</p>
              </button>
            ))}
          </div>

          {/* Right Thread Context */}
          {activeReply && (
            <Card className="lg:col-span-7">
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#14121B]/10 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-[#14121B]">
                      {activeReply.subject || "(No Subject)"}
                    </h2>
                    <p className="text-xs font-medium text-[#4D4A5E]">
                      From <span className="font-mono font-bold text-[#14121B]">{activeReply.from_email}</span> &rarr;{" "}
                      <span className="font-mono font-bold text-[#14121B]">{activeReply.inbox_email}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeReply.intent_label && (
                      <Badge variant="cobalt">Intent: {activeReply.intent_label}</Badge>
                    )}
                    {activeReply.ooo_return_at && (
                      <Badge variant="amber">
                        Auto-Resume: {new Date(activeReply.ooo_return_at).toLocaleDateString()}
                      </Badge>
                    )}
                    {activeReply.referral_email && (
                      <Badge variant="violet">Referral: {activeReply.referral_email}</Badge>
                    )}
                    <Badge variant="emerald">
                      <MailCheck className="h-3 w-3" />
                      Sequence: {activeReply.sequence_status}
                    </Badge>
                  </div>
                </div>

                {/* Sentiment Tags */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[#4D4A5E]">Tag Sentiment:</span>
                  {["INTERESTED", "QUESTION", "REFERRAL", "NOT_INTERESTED"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => markSentiment(activeReply.id, tag)}
                      className={`rounded-full border-2 border-[#14121B] px-3 py-0.5 text-[11px] font-bold transition-all cursor-pointer ${
                        activeReply.sentiment === tag
                          ? "bg-[#4B2BFF] text-white shadow-[2px_2px_0px_#14121B]"
                          : "bg-[#FAF7F0] text-[#14121B] hover:bg-[#FFD22B]"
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
                      className="rounded-2xl border-2 border-[#14121B]/15 bg-[#FAF7F0] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-[#4D4A5E]">
                        <span className="font-mono font-bold text-[#14121B]">
                          Outbound Step {t.step_number}
                        </span>
                        <Badge variant={t.status === "CANCELLED" ? "rose" : "slate"}>
                          {t.status}
                        </Badge>
                      </div>
                      <p className="text-xs font-bold text-[#14121B]">{t.subject}</p>
                      <p className="text-xs text-[#4D4A5E] whitespace-pre-wrap">{t.body_text}</p>
                    </div>
                  ))}

                  {/* Prospect Reply */}
                  <div className="rounded-2xl border-2 border-[#14121B] bg-[#E2FCEF] p-4 shadow-[4px_4px_0px_#14121B] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#055C42]">
                        Prospect Reply ({activeReply.from_email})
                      </span>
                      <span className="font-mono font-semibold text-[#055C42]">
                        {new Date(activeReply.received_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#14121B] whitespace-pre-wrap">
                      {activeReply.body_snippet}
                    </p>
                  </div>
                </div>

                {/* AI Reply Co-Pilot Composer */}
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[#14121B]">
                      AI Reply Co-Pilot
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleAiDraftReply(activeReply)}
                      disabled={draftingReply}
                    >
                      {draftingReply ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-[#FF4D24]" />
                      )}
                      AI Draft Response
                    </Button>
                  </div>
                  {replyFeedback && (
                    <p className="text-xs font-bold text-[#055C42]">{replyFeedback}</p>
                  )}
                  {replyError && (
                    <p className="text-xs font-bold text-[#BE123C]">{replyError}</p>
                  )}
                  <Input
                    placeholder={`Re: ${activeReply.subject || "Follow-up"}`}
                    value={replySubject}
                    onChange={(e) => setReplySubject(e.target.value)}
                    className="h-9 bg-white text-xs"
                  />
                  <Textarea
                    rows={3}
                    placeholder="Click 'AI Draft Response' or write your reply..."
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    className="bg-white text-xs"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleSendThreadReply(activeReply)}
                      disabled={sendingReply || !replyBody.trim()}
                    >
                      {sendingReply ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Send In-Thread Reply
                    </Button>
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
