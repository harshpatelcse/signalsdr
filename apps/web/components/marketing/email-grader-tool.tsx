"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api";

export function EmailGraderTool() {
  const [subject, setSubject] = useState("SOC2 prep at Acme");
  const [bodyText, setBodyText] = useState(
    "Hi Maya,\n\nNoticed Acme just opened a Founding Security Lead role on Ashby. Teams at that stage usually spend 30+ hours a month gathering audit screenshots manually.\n\nWorth sending a 90-second walkthrough on how we automate that?"
  );
  const [targetDomain, setTargetDomain] = useState("acme.io");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState("");

  async function handleGrade(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/api/v1/tools/email-grader", {
        method: "POST",
        body: JSON.stringify({ subject, body_text: bodyText, target_domain: targetDomain }),
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || "Could not grade email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form onSubmit={handleGrade} className="lg:col-span-6 space-y-4">
              <Badge variant="cobalt">
                <Sparkles className="h-3 w-3" />
                ZERO-SIGNUP COPY QA &amp; ANTI-SLOP SCANNER
              </Badge>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Subject Line</label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. SOC2 prep at Acme"
                />
                <p className="text-[11px] font-mono text-[#4D4A5E]">
                  Mobile Preview ({subject.length}/45 chars):{" "}
                  <span className="font-bold text-[#14121B]">
                    {subject.slice(0, 45)}{subject.length > 45 ? "..." : ""}
                  </span>
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Cold Email Body (Plain Text)</label>
                <Textarea
                  rows={7}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Paste your cold email draft..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#14121B]">Prospect Domain (Optional)</label>
                <Input
                  value={targetDomain}
                  onChange={(e) => setTargetDomain(e.target.value)}
                  placeholder="acme.io"
                />
              </div>
              <Button type="submit" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Grade Cold Email
              </Button>
              {error && (
                <div className="rounded-xl border-2 border-[#BE123C] bg-[#FFF0F3] p-3 text-xs font-bold text-[#9F1239]">
                  {error}
                </div>
              )}
            </form>

            <div className="lg:col-span-6 space-y-4">
              {!result ? (
                <div className="rounded-2xl border-2 border-dashed border-[#14121B]/30 bg-[#FAF7F0] p-8 text-center space-y-2">
                  <p className="font-display text-lg font-extrabold text-[#14121B]">
                    Instant Inbox &amp; Anti-Slop Audit
                  </p>
                  <p className="text-xs text-[#4D4A5E]">
                    Checks Flesch-Kincaid grade level, AI-slop clichés (&ldquo;hope this finds you well&rdquo;, &ldquo;delve&rdquo;), spam triggers, link density, and unrendered {`{{variables}}`}.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-5 shadow-[4px_4px_0px_#14121B]">
                    <div>
                      <p className="text-xs font-bold uppercase text-[#4D4A5E]">Deliverability &amp; Clarity Score</p>
                      <p className="font-display text-4xl font-extrabold text-[#14121B]">
                        {result.qa_score}/100
                      </p>
                    </div>
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#14121B] bg-[#14EB9B] font-display text-2xl font-extrabold text-[#14121B] shadow-[3px_3px_0px_#14121B]">
                      {result.grade}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                      <span className="text-[#4D4A5E] font-bold">Words</span>
                      <p className="font-mono text-lg font-extrabold text-[#14121B]">{result.word_count}</p>
                    </div>
                    <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                      <span className="text-[#4D4A5E] font-bold">Reading Grade</span>
                      <p className="font-mono text-lg font-extrabold text-[#14121B]">
                        {result.readability?.flesch_kincaid_grade}
                      </p>
                    </div>
                    <div className="rounded-xl border-2 border-[#14121B] bg-[#FAF7F0] p-3">
                      <span className="text-[#4D4A5E] font-bold">Links</span>
                      <p className="font-mono text-lg font-extrabold text-[#14121B]">{result.link_count}</p>
                    </div>
                  </div>

                  {(result.issues || []).length === 0 ? (
                    <div className="rounded-2xl border-2 border-[#14121B] bg-[#E2FCEF] p-4 flex items-center gap-2 text-xs font-bold text-[#055C42]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      Clean, human-sounding cold email! Ready for primary inbox outreach.
                    </div>
                  ) : (
                    <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF0F3] p-4 space-y-2">
                      <p className="text-xs font-extrabold text-[#9F1239] flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4" />
                        Issues to Fix ({result.issues.length})
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs font-medium text-[#9F1239]">
                        {result.issues.map((iss: string, i: number) => (
                          <li key={i}>{iss}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
