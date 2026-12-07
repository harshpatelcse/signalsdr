"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BookOpen,
  Inbox,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  MessageSquareReply,
  Send,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";
import { apiRequest, clearAuthToken, getAuthToken } from "@/lib/api";

interface MeResponse {
  user: { id: string; email: string; full_name: string };
  workspace: { id: string; name: string; plan_tier: string; byok_configured: string[] };
  llm_health: Array<{ provider_id: string; label: string; status: string }>;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "1-Click Autopilot", icon: LayoutDashboard },
  { href: "/onboarding", label: "Business & Questions", icon: Sparkles },
  { href: "/campaigns", label: "Campaigns & Emails", icon: Send },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/inboxes", label: "Connected Emails", icon: Inbox },
  { href: "/replies", label: "Replies", icon: MessageSquareReply },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    apiRequest<MeResponse>("/api/v1/auth/me")
      .then((data) => {
        setMe(data);
        setLoading(false);
      })
      .catch(() => {
        clearAuthToken();
        router.replace("/login");
      });
  }, [router]);

  function handleLogout() {
    clearAuthToken();
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen poster-grid-bg flex items-center justify-center">
        <div className="space-y-3 text-center">
          <div className="mx-auto h-10 w-10 rounded-xl border-2 border-[#14121B] bg-[#FF4D24] shadow-[3px_3px_0px_#14121B] animate-pulse" />
          <p className="font-display text-sm font-bold text-[#14121B]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  const healthyProviders = (me?.llm_health || []).filter((p) => p.status === "HEALTHY").length;

  const renderSidebar = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#14121B] text-[#FAF7F0] border-r-2 border-[#14121B]">
      <div>
        <div className="flex h-16 items-center justify-between px-5 border-b border-[#322E42]">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
            <BrandLogo dark />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-[#B8B3CC] hover:bg-[#1D1A27] hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 py-4">
          <div className="rounded-2xl border border-[#322E42] bg-[#1D1A27] px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-display text-xs font-bold text-[#FAF7F0]">
                {me?.workspace.name || "Workspace"}
              </span>
              <Badge variant="amber">{me?.workspace.plan_tier || "FREE"}</Badge>
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-[#B8B3CC]">
              {me?.user.email}
            </p>
          </div>
        </div>

        <nav className="px-3 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  active
                    ? "text-[#14121B]"
                    : "text-[#C8C2DC] hover:bg-[#1D1A27] hover:text-[#FAF7F0]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? "dashboard-nav-mobile" : "dashboard-nav-desktop"}
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-xl bg-[#FF4D24] shadow-[3px_3px_0px_#FFD22B]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    active ? "text-[#14121B]" : "text-[#FFD22B]"
                  }`}
                  strokeWidth={2}
                />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[#322E42] space-y-3">
        <div className="rounded-2xl border border-[#322E42] bg-[#1D1A27] px-3.5 py-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#FAF7F0]">
              <Activity className="h-3.5 w-3.5 text-[#14EB9B]" strokeWidth={2} />
              AI Engine
            </span>
            <span
              className={`font-mono font-bold ${
                healthyProviders > 0 ? "text-[#14EB9B]" : "text-[#FFD22B]"
              }`}
            >
              {healthyProviders > 0 ? `${healthyProviders} Ready` : "Add Key"}
            </span>
          </div>
          {healthyProviders === 0 && (
            <Link href="/settings" className="block text-[11px] font-semibold text-[#FFD22B] hover:underline">
              Add OpenRouter key &rarr;
            </Link>
          )}
        </div>

        <Link
          href="/guides"
          onClick={() => setMobileOpen(false)}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#C8C2DC] hover:bg-[#1D1A27] hover:text-[#FFD22B] transition-colors"
        >
          <BookOpen className="h-4 w-4 text-[#FFD22B]" strokeWidth={1.8} />
          Guides &amp; Playbooks
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#B8B3CC] hover:bg-[#1D1A27] hover:text-[#FF785A] cursor-pointer transition-colors"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.8} />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen poster-grid-bg flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              initial={reduceMotion ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduceMotion ? undefined : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 32 }}
              className="w-72 h-full"
            >
              {renderSidebar(true)}
            </motion.div>
            <div
              className="flex-1 bg-[#14121B]/65 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b-2 border-[#14121B] bg-[#FAF7F0]/92 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl border-2 border-[#14121B] bg-white p-2 text-[#14121B] shadow-[2px_2px_0px_#14121B]"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 rounded-full border border-[#14121B]/20 bg-[#E2FCEF] px-3 py-1 text-xs font-bold text-[#055C42]">
              <MailCheck className="h-3.5 w-3.5 text-[#055C42]" strokeWidth={2} />
              <span>AI Outreach &amp; Auto-Stop on Reply Active</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="rounded-xl border-2 border-[#14121B] bg-[#FF4D24] px-3.5 py-1.5 text-xs font-extrabold text-[#14121B] shadow-[3px_3px_0px_#14121B] hover:bg-[#FF633F] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[1px] active:translate-y-[1px] transition-all"
            >
              + 1-Click Autopilot
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <motion.div
            key={pathname}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
