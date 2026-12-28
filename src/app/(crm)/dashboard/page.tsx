import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Target,
  TrendingUp,
  UserSquare2,
  Users,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { repoGetDashboard } from "@/lib/repository";
import { DashboardCharts } from "@/components/DashboardCharts";
import { EmptyState } from "@/components/EmptyState";
import {
  cn,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  getRoleLabel,
  getStageBadgeClass,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSession();
  const summary = await repoGetDashboard(session.user);
  const { target } = summary;
  const clampedPct = Math.min(100, target.achievement_pct);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            {getRoleLabel(summary.role)} Overview · {formatMonthLabel(summary.month)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Welcome back, {session.user.full_name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {summary.role === "master_admin"
              ? "Organization-wide visibility across all Development Officer divisions."
              : summary.role === "do"
                ? `Managing ${session.team?.name ?? "your division"} — strictly isolated from other DO teams.`
                : "Your personal pipeline, monthly target progress, and follow-up schedule."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/leads?stale=true" className="crm-btn-secondary">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            {summary.stale_leads} Stale (14d+)
          </Link>
          <Link href="/leads" className="crm-btn-primary">
            Open Leads Pipeline
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Actual Issued vs Target */}
        <div className="crm-card p-5 bg-gradient-to-br from-[#064e3b] to-[#022c22] text-white border-emerald-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
              Issued Premium (Actual)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            </div>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold tabular-nums">
            {formatCurrency(target.actual_issued_premium)}
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-emerald-200/85 mb-1.5">
              <span>Target: {formatCompactCurrency(target.target_premium)}</span>
              <span className="font-bold text-emerald-300">{target.achievement_pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-950">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${clampedPct}%` }}
              />
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-emerald-200/75">
            {target.issued_policies} of {target.target_policies} target policies issued this month
          </p>
        </div>

        {/* Open Pipeline */}
        <div className="crm-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Pipeline
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {formatCompactCurrency(target.pipeline_estimated_premium)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary.open_leads} open leads (excluded from actual issued total)
          </p>
          <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Target className="h-3.5 w-3.5" />
            Gap to target: {formatCurrency(target.gap_premium)}
          </div>
        </div>

        {/* Stale Alerts */}
        <div className="crm-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Stale Leads (14d+)
            </span>
            <div
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg",
                summary.stale_leads > 0
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600"
              )}
            >
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {summary.stale_leads}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Open leads with no activity for 14+ days
          </p>
          <Link
            href="/leads?stale=true"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
          >
            Review stale queue <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Meetings & Conversion */}
        <div className="crm-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending DO Meetings
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {summary.pending_meetings}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Closed win rate: <span className="font-semibold text-slate-800">{summary.conversion_rate}%</span> ({summary.total_leads} total leads)
          </p>
          <Link
            href="/meetings"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            Manage meetings <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Charts */}
      <DashboardCharts summary={summary} />

      {/* Master Admin: Division Comparison Table */}
      {summary.role === "master_admin" ? (
        <div className="crm-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Division Performance (Strict DO Isolation)
              </h3>
              <p className="text-xs text-slate-500">
                Each Development Officer sees only their own division&apos;s data.
              </p>
            </div>
            <Link href="/targets" className="text-xs font-semibold text-emerald-700 hover:underline">
              Edit Targets
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Division</th>
                  <th className="px-5 py-3">DO</th>
                  <th className="px-5 py-3 text-right">Agents</th>
                  <th className="px-5 py-3 text-right">Leads</th>
                  <th className="px-5 py-3 text-right">Stale</th>
                  <th className="px-5 py-3 text-right">Target</th>
                  <th className="px-5 py-3 text-right">Issued Actual</th>
                  <th className="px-5 py-3 text-right">Achievement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.teams.map((t) => (
                  <tr key={t.team_id} className="hover:bg-emerald-50/30">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {t.team_name}
                      <div className="text-xs font-normal text-slate-500">{t.region}</div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{t.do_name}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums">{t.active_agents}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums">{t.total_leads}</td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      <span
                        className={cn(
                          "font-semibold",
                          t.stale_leads > 0 ? "text-amber-700" : "text-slate-500"
                        )}
                      >
                        {t.stale_leads}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-slate-600">
                      {formatCurrency(t.target_premium)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-emerald-700">
                      {formatCurrency(t.actual_issued_premium)}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        {t.achievement_pct}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Bottom Grid: Recent Activity + Stale Watchlist + Team Leaderboard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="crm-card p-5 xl:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Recent Lead Activity</h3>
            <Link href="/leads" className="text-xs font-semibold text-emerald-700 hover:underline">
              View all
            </Link>
          </div>
          {summary.recent_leads.length === 0 ? (
            <EmptyState
              icon={UserSquare2}
              title="No leads yet"
              description="Add your first insurance prospect to start tracking stages and targets."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recent_leads.map((lead) => (
                <Link
                  key={lead.id}
                  href={`/leads/${lead.id}`}
                  className="flex items-center justify-between gap-3 py-3 transition hover:bg-emerald-50/40 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-sm text-slate-900">
                        {lead.full_name}
                      </span>
                      {lead.is_stale ? (
                        <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {lead.days_inactive}d idle
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {lead.policy_type} · {lead.agent_name} · {formatDate(lead.last_activity_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="hidden sm:inline text-xs font-semibold text-slate-700 tabular-nums">
                      {formatCurrency(
                        lead.stage === "Policy Issued"
                          ? lead.issued_premium
                          : lead.estimated_premium
                      )}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                        getStageBadgeClass(lead.stage)
                      )}
                    >
                      {lead.stage}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="crm-card p-5 xl:col-span-5">
          {summary.role !== "agent" ? (
            <>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900">Agent Scoreboard</h3>
                <Link href="/team" className="text-xs font-semibold text-emerald-700 hover:underline">
                  Manage team
                </Link>
              </div>
              {summary.agents.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No agents assigned"
                  description="Provision agents to begin assigning leads and targets."
                />
              ) : (
                <div className="space-y-3">
                  {summary.agents.map((a) => (
                    <div
                      key={a.agent_id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {a.full_name}
                            </span>
                            {!a.is_active ? (
                              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                Inactive
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {a.open_leads} open · {a.issued_policies} issued · {a.stale_leads} stale
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(a.actual_issued_premium)}
                          </div>
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            of {formatCompactCurrency(a.target_premium)} ({a.achievement_pct}%)
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.min(100, a.achievement_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900">Urgent Stale Follow-ups</h3>
                <Link
                  href="/leads?stale=true"
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  View all
                </Link>
              </div>
              {summary.stale_lead_list.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="All caught up!"
                  description="None of your open leads have been inactive for 14 or more days."
                />
              ) : (
                <div className="space-y-2.5">
                  {summary.stale_lead_list.map((lead) => (
                    <Link
                      key={lead.id}
                      href={`/leads/${lead.id}`}
                      className="block rounded-xl border border-amber-200 bg-amber-50/70 p-3 transition hover:bg-amber-50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">
                          {lead.full_name}
                        </span>
                        <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          {lead.days_inactive}d idle
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {lead.stage} · {lead.policy_type} · {lead.phone}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
