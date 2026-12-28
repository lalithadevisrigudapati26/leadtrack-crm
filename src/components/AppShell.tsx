"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  Download,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Target,
  Users,
  UserSquare2,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { AppSession } from "@/lib/types";
import { cn, getInitials, getRoleLabel } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["master_admin", "do", "agent"] },
  { href: "/leads", label: "Leads Pipeline", icon: UserSquare2, roles: ["master_admin", "do", "agent"] },
  { href: "/meetings", label: "Meeting Requests", icon: CalendarClock, roles: ["master_admin", "do", "agent"] },
  { href: "/targets", label: "Monthly Targets", icon: Target, roles: ["master_admin", "do", "agent"] },
  { href: "/team", label: "Team & Agents", icon: Users, roles: ["master_admin", "do"] },
];

export function AppShell({
  session,
  children,
}: {
  session: AppSession;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
      if (!res.ok) {
        setLoggingOut(false);
        return;
      }
      // Full document navigation clears Next.js in-memory client router cache
      window.location.assign("/login");
    } catch {
      setLoggingOut(false);
    }
  }

  async function handleInstallPwa() {
    if (!installEvent) return;
    await installEvent.prompt();
    const res = await installEvent.userChoice;
    if (res.outcome === "accepted") {
      setInstallEvent(null);
    }
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(session.user.role));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#03241c] text-emerald-50">
      <div className="flex items-center justify-between px-5 py-5 border-b border-emerald-900/70">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <BrandLogo dark />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-emerald-300 hover:bg-emerald-900/60 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Role & Division scope badge */}
      <div className="mx-4 mt-4 rounded-xl bg-emerald-950/80 border border-emerald-800/60 p-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{getRoleLabel(session.user.role)}</span>
        </div>
        <p className="mt-1 text-xs text-emerald-100/80 truncate">
          {session.team ? `${session.team.name}` : "Global Access — All Divisions"}
        </p>
      </div>

      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Primary Navigation">
        {visibleNav.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-emerald-600 text-white shadow-sm shadow-emerald-950/40"
                  : "text-emerald-100/75 hover:bg-emerald-900/60 hover:text-white"
              )}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-emerald-900/70 p-4">
        {installEvent ? (
          <button
            type="button"
            onClick={handleInstallPwa}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Install LeadTrack App
          </button>
        ) : null}

        <div className="flex items-center gap-3 rounded-xl bg-emerald-950/60 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
            {getInitials(session.user.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {session.user.full_name}
            </p>
            <p className="truncate text-[11px] text-emerald-300/75">
              {session.user.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-800/80 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-900/70 hover:text-white disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f7f5]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Mobile Header + Honest Data Mode Banner */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              <span>
                {session.mode === "supabase"
                  ? "Supabase Auth & PostgreSQL RLS Active"
                  : "Local Demo Mode — Simulated Auth & Isolation"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {session.mode === "demo" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Demo Mode</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">RLS Protected</span>
              </span>
            )}
          </div>
        </header>

        {session.mode === "demo" ? (
          <div className="border-b border-amber-200/80 bg-amber-50/75 px-4 py-2 text-xs text-amber-900 lg:px-8">
            <strong>Notice:</strong> Supabase credentials are not configured, so LeadTrack is running in <strong>Local Demo Mode</strong> with realistic dummy data. Server-side role and cross-DO checks are simulated in the API layer — add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to enable real Supabase Auth & PostgreSQL RLS.
          </div>
        ) : null}

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
