"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RoiCalculatorTool() {
  const [targetMeetings, setTargetMeetings] = useState(12);
  const [replyRatePct, setReplyRatePct] = useState(4.5);
  const [positiveSharePct, setPositiveSharePct] = useState(35);
  const [meetingBookPct, setMeetingBookPct] = useState(60);
  const [safeDailyPerInbox, setSafeDailyPerInbox] = useState(25);

  const math = useMemo(() => {
    const posRepliesNeeded = targetMeetings / Math.max(meetingBookPct / 100, 0.05);
    const totalRepliesNeeded = posRepliesNeeded / Math.max(positiveSharePct / 100, 0.05);
    const prospectsPerMonth = Math.ceil(totalRepliesNeeded / Math.max(replyRatePct / 100, 0.005));
    const workingDays = 22;
    const totalTouchPointsPerMonth = prospectsPerMonth * 3; // 3-step avg sequence
    const dailySendsNeeded = Math.ceil(totalTouchPointsPerMonth / workingDays);
    const inboxesNeeded = Math.max(1, Math.ceil(dailySendsNeeded / Math.max(safeDailyPerInbox, 5)));
    const domainsNeeded = Math.max(1, Math.ceil(inboxesNeeded / 3));
    const estCostWithSaas = inboxesNeeded * 7 + domainsNeeded * 12 / 12 + 185; // vs Clay + sequencer
    return {
      prospectsPerMonth,
      dailySendsNeeded,
      inboxesNeeded,
      domainsNeeded,
      estCostWithSaas: Math.round(estCostWithSaas),
    };
  }, [targetMeetings, replyRatePct, positiveSharePct, meetingBookPct, safeDailyPerInbox]);

  return (
    <section className="py-16 lg:py-24 poster-cream-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border-2 border-[#14121B] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#14121B]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              <Badge variant="amber">
                <Calculator className="h-3 w-3" />
                SAFE DELIVERABILITY &amp; SUBDOMAIN CAPACITY CALCULATOR
              </Badge>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#14121B]">Target Booked Meetings / Mo</label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={targetMeetings}
                    onChange={(e) => setTargetMeetings(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#14121B]">Expected Reply Rate (%)</label>
                  <Input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={30}
                    value={replyRatePct}
                    onChange={(e) => setReplyRatePct(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#14121B]">Positive Reply Share (%)</label>
                  <Input
                    type="number"
                    min={5}
                    max={95}
                    value={positiveSharePct}
                    onChange={(e) => setPositiveSharePct(Number(e.target.value) || 20)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#14121B]">Positive &rarr; Booked (%)</label>
                  <Input
                    type="number"
                    min={5}
                    max={100}
                    value={meetingBookPct}
                    onChange={(e) => setMeetingBookPct(Number(e.target.value) || 30)}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-[#14121B]">Safe Daily Sends / Inbox (20–30 Recommended)</label>
                  <Input
                    type="number"
                    min={5}
                    max={50}
                    value={safeDailyPerInbox}
                    onChange={(e) => setSafeDailyPerInbox(Number(e.target.value) || 25)}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#E2FCEF] p-4 shadow-[4px_4px_0px_#14121B]">
                  <span className="text-xs font-bold text-[#055C42]">Secondary Domains Needed</span>
                  <p className="font-display text-3xl font-extrabold text-[#14121B] mt-1">{math.domainsNeeded}</p>
                  <span className="text-[11px] text-[#055C42]">Max 3 mailboxes/domain</span>
                </div>
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FFF7D6] p-4 shadow-[4px_4px_0px_#14121B]">
                  <span className="text-xs font-bold text-[#4D4A5E]">Sender Inboxes Needed</span>
                  <p className="font-display text-3xl font-extrabold text-[#14121B] mt-1">{math.inboxesNeeded}</p>
                  <span className="text-[11px] text-[#4D4A5E]">{math.dailySendsNeeded} total emails/day</span>
                </div>
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#EDE9FF] p-4">
                  <span className="text-xs font-bold text-[#371AD6]">Prospects / Month</span>
                  <p className="font-display text-2xl font-extrabold text-[#14121B] mt-1">{math.prospectsPerMonth}</p>
                </div>
                <div className="rounded-2xl border-2 border-[#14121B] bg-[#FAF7F0] p-4">
                  <span className="text-xs font-bold text-[#4D4A5E]">Legacy SaaS Savings</span>
                  <p className="font-display text-2xl font-extrabold text-[#055C42] mt-1">~${math.estCostWithSaas}/mo</p>
                </div>
              </div>
              <Button asChild className="w-full">
                <Link href="/signup">Launch This Infrastructure Free on SignalSDR &rarr;</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
