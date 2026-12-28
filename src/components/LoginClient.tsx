"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { DemoAccountMeta } from "@/lib/demo-seed";
import { getRoleLabel } from "@/lib/utils";

export function LoginClient({
  mode,
  demoAccounts,
}: {
  mode: "supabase" | "demo";
  demoAccounts: DemoAccountMeta[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitLogin(loginEmail: string, loginPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to sign in. Check your credentials.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please retry.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin(email, password);
  }

  function fillDemo(acc: DemoAccountMeta) {
    setEmail(acc.email);
    setPassword(acc.password);
    setError(null);
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f4f7f5]">
      {/* Left Emerald Showcase */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#022c22] p-12 text-white">
        <div
          className="pointer-events-none absolute -top-32 -right-32 h-[520px] w-[520px] rounded-full bg-emerald-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 h-[460px] w-[460px] rounded-full bg-teal-400/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandLogo dark />
        </div>

        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Invite-Only Access · Strict DO Isolation
          </span>
          <h1 className="mt-6 text-4xl xl:text-5xl font-bold tracking-tight leading-[1.12]">
            Close more policies with{" "}
            <span className="text-emerald-400">zero pipeline leakage.</span>
          </h1>
          <p className="mt-4 text-base text-emerald-100/75 leading-relaxed">
            Built for insurance divisions, Development Officers, and field agents. Track
            every stage from initial contact to issued policy with real target-versus-actual
            accountability.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-700/50 bg-emerald-950/60 p-4 backdrop-blur-sm">
              <BarChart3 className="h-5 w-5 text-emerald-400" />
              <div className="mt-3 text-xl font-bold">Issued Only</div>
              <div className="mt-0.5 text-xs text-emerald-200/70">
                Strict actual premium rule
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-700/50 bg-emerald-950/60 p-4 backdrop-blur-sm">
              <Users className="h-5 w-5 text-emerald-400" />
              <div className="mt-3 text-xl font-bold">3 Roles</div>
              <div className="mt-0.5 text-xs text-emerald-200/70">
                Admin, DO & Agent views
              </div>
            </div>
            <div className="rounded-2xl border border-emerald-700/50 bg-emerald-950/60 p-4 backdrop-blur-sm">
              <Lock className="h-5 w-5 text-emerald-400" />
              <div className="mt-3 text-xl font-bold">RLS Ready</div>
              <div className="mt-0.5 text-xs text-emerald-200/70">
                PostgreSQL row isolation
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-200/60">
          <span>LeadTrack CRM · Bluconn Edition</span>
          <span>No public signup · Provisioned by Master Admin</span>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo />
          </div>

          <div className="crm-card p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Sign in to LeadTrack
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Enter your assigned workspace credentials. Public registration is disabled.
              </p>
            </div>

            {mode === "demo" ? (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <span className="font-semibold">Local Demo Mode active.</span> Supabase
                  env vars are not set yet. Select a demo role below to explore with
                  simulated server-side isolation.
                </div>
              </div>
            ) : null}

            {error ? (
              <div
                className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
                role="alert"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="crm-label">
                  Work Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@leadtrack.demo"
                  className="crm-input"
                />
              </div>

              <div>
                <label htmlFor="password" className="crm-label">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="crm-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4.5 w-4.5" />
                    ) : (
                      <Eye className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="crm-btn-primary w-full py-3"
              >
                {loading ? "Signing in..." : "Sign in"}
                {!loading ? <ArrowRight className="h-4 w-4" /> : null}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500">
              Need an account or password reset? Contact your Development Officer or Master
              Admin.
            </p>
          </div>

          {/* Demo Credential Quick Picker (ONLY shown when Supabase is not configured) */}
          {mode === "demo" && demoAccounts.length > 0 ? (
            <div className="mt-5 crm-card p-4">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Demo Accounts (Click to Autofill)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  pw: LeadTrack@2026
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoAccounts
                  .filter((a) =>
                    [
                      "admin@leadtrack.demo",
                      "priya.nair@leadtrack.demo",
                      "rohan.kulkarni@leadtrack.demo",
                      "aarav.sharma@leadtrack.demo",
                      "ananya.rao@leadtrack.demo",
                    ].includes(a.email)
                  )
                  .map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => fillDemo(acc)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-emerald-400 hover:bg-emerald-50/70"
                    >
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {acc.full_name}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium">
                        {getRoleLabel(acc.role)}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {acc.team_label}
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
