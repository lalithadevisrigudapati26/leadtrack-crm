"use client";

import { useState } from "react";
import { CheckCircle2, Info, Save, Target } from "lucide-react";
import { Modal } from "./Modal";
import type { DashboardSummary, Profile, Team, UserRole } from "@/lib/types";
import {
  formatCurrency,
  formatMonthLabel,
  getRecentMonthKeys,
} from "@/lib/utils";

export function TargetsClient({
  initialSummary,
  role,
  teams,
  profiles,
}: {
  initialSummary: DashboardSummary;
  role: UserRole;
  teams: Team[];
  profiles: Profile[];
}) {
  const [summary, setSummary] = useState(initialSummary);
  const [month, setMonth] = useState(initialSummary.month);
  const [loading, setLoading] = useState(false);
  const [editTarget, setEditTarget] = useState<{
    team_id: string;
    agent_id: string | null;
    label: string;
    target_premium: string;
    target_policies: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const monthOptions = getRecentMonthKeys(6);

  async function loadMonth(nextMonth: string) {
    setMonth(nextMonth);
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?month=${encodeURIComponent(nextMonth)}`);
      if (res.ok) {
        const data = (await res.json()) as DashboardSummary;
        setSummary(data);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: editTarget.team_id,
          agent_id: editTarget.agent_id,
          month,
          target_premium: Number(editTarget.target_premium),
          target_policies: Number(editTarget.target_policies),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update target");
        return;
      }
      setEditTarget(null);
      await loadMonth(month);
      setToast("Monthly target updated and achievement recalculated.");
      setTimeout(() => setToast(null), 3500);
    } finally {
      setSaving(false);
    }
  }

  const { target } = summary;
  const activeAgents = profiles.filter((p) => p.role === "agent" && p.is_active);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Performance Accountability
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Monthly Targets
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Target-versus-actual calculations for {formatMonthLabel(month)}.
          </p>
        </div>

        <select
          value={month}
          onChange={(e) => void loadMonth(e.target.value)}
          className="crm-input w-auto min-w-[170px]"
          aria-label="Select month"
        >
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {/* Strict rule notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-900">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
        <div>
          <strong>Strict Issued Policy Rule:</strong> Actual premium counts{" "}
          <strong>only leads in the Policy Issued stage</strong> for the selected month.
          Pipeline estimates (New through Proposal Submitted) and Lost leads are excluded
          from actual achievement.
        </div>
      </div>

      {toast ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crm-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Monthly Target
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "..." : formatCurrency(target.target_premium)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {target.target_policies} target policies
          </div>
        </div>
        <div className="crm-card p-5 border-emerald-200 bg-emerald-50/40">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Actual Issued Premium
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-800 tabular-nums">
            {loading ? "..." : formatCurrency(target.actual_issued_premium)}
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            {target.issued_policies} policy(ies) issued
          </div>
        </div>
        <div className="crm-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Achievement
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "..." : `${target.achievement_pct}%`}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.min(100, target.achievement_pct)}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
            Policies: {loading ? "..." : `${target.policy_achievement_pct}%`} ({target.issued_policies}/{target.target_policies})
          </div>
        </div>
        <div className="crm-card p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Remaining Gap
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? "..." : formatCurrency(target.gap_premium)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Open pipeline: {formatCurrency(target.pipeline_estimated_premium)}
          </div>
        </div>
      </div>

      {/* Division Targets (Master Admin & DO) */}
      {role !== "agent" ? (
        <div className="crm-card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Division Monthly Targets</h2>
              <p className="text-xs text-slate-500">
                Top-level premium and policy targets per DO division.
              </p>
            </div>
            <Target className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Division</th>
                  <th className="px-4 py-3 text-right">Target Premium</th>
                  <th className="px-4 py-3 text-right">Issued Actual</th>
                  <th className="px-4 py-3 text-right">Issued Count</th>
                  <th className="px-4 py-3 text-right">Achievement</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.teams.map((t) => (
                  <tr key={t.team_id} className="hover:bg-emerald-50/30">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {t.team_name}
                      <div className="text-xs font-normal text-slate-500">DO: {t.do_name}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {formatCurrency(t.target_premium)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatCurrency(t.actual_issued_premium)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {t.issued_policies} / {t.target_policies}
                      <div className="text-[10px] font-semibold text-emerald-700">
                        {t.policy_achievement_pct}%
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        {t.achievement_pct}%
                      </span>
                      <div className="text-[10px] text-slate-500 mt-0.5">premium</div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setEditTarget({
                            team_id: t.team_id,
                            agent_id: null,
                            label: `${t.team_name} (Division)`,
                            target_premium: String(t.target_premium),
                            target_policies: String(t.target_policies || 4),
                          })
                        }
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Edit Target
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Agent Targets Breakdown */}
      {role !== "agent" ? (
        <div className="crm-card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Agent Targets vs Actual</h2>
              <p className="text-xs text-slate-500">
                Assign or update monthly targets for individual agents.
              </p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Agent</th>
                  <th className="px-4 py-3">Division</th>
                  <th className="px-4 py-3 text-right">Target Premium</th>
                  <th className="px-4 py-3 text-right">Issued Actual</th>
                  <th className="px-4 py-3 text-right">Achievement</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.agents.map((a) => (
                  <tr key={a.agent_id} className="hover:bg-emerald-50/30">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {a.full_name}
                      {!a.is_active ? (
                        <span className="ml-2 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          Inactive
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{a.team_name}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {formatCurrency(a.target_premium)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatCurrency(a.actual_issued_premium)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        {a.achievement_pct}%
                      </span>
                      <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                        Policies: {a.policy_achievement_pct}% ({a.issued_policies}/{a.target_policies})
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {a.is_active ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEditTarget({
                              team_id: a.team_id,
                              agent_id: a.agent_id,
                              label: a.full_name,
                              target_premium: String(a.target_premium),
                              target_policies: String(a.target_policies || 2),
                            })
                          }
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          Edit Target
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Deactivated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Set Target Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Target: ${editTarget?.label ?? ""}`}
        subtitle={`Applying to ${formatMonthLabel(month)} (${teams.length} accessible division(s), ${activeAgents.length} active agent(s)).`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveTarget} className="space-y-4">
          <div>
            <label className="crm-label" htmlFor="tgt-prem">
              Target Premium (INR) *
            </label>
            <input
              id="tgt-prem"
              type="number"
              min="0"
              step="1000"
              required
              className="crm-input tabular-nums"
              value={editTarget?.target_premium ?? "0"}
              onChange={(e) =>
                setEditTarget((prev) =>
                  prev ? { ...prev, target_premium: e.target.value } : null
                )
              }
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="tgt-pol">
              Target Issued Policies *
            </label>
            <input
              id="tgt-pol"
              type="number"
              min="0"
              required
              className="crm-input tabular-nums"
              value={editTarget?.target_policies ?? "0"}
              onChange={(e) =>
                setEditTarget((prev) =>
                  prev ? { ...prev, target_policies: e.target.value } : null
                )
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="crm-btn-primary">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Target"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
