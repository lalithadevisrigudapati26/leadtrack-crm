"use client";

import { useState } from "react";
import {
  Plus,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import { Modal } from "./Modal";
import { EmptyState } from "./EmptyState";
import type { AgentPerformanceRow, Team, UserRole } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";

export function TeamClient({
  initialAgents,
  teams,
  role,
}: {
  initialAgents: AgentPerformanceRow[];
  teams: Team[];
  role: UserRole;
}) {
  const [agents, setAgents] = useState(initialAgents);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Deactivation & reassignment modal
  const [targetAgent, setTargetAgent] = useState<AgentPerformanceRow | null>(null);
  const [replacementId, setReplacementId] = useState("");
  const [includeClosed, setIncludeClosed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Add Agent modal (Master Admin only)
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newTeamId, setNewTeamId] = useState(teams[0]?.id ?? "");
  const [newPassword, setNewPassword] = useState("");

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  async function refresh() {
    const res = await fetch("/api/dashboard");
    if (res.ok) {
      const data = await res.json();
      setAgents(data.agents);
    }
  }

  function openDeactivate(agent: AgentPerformanceRow) {
    setError(null);
    const eligible = agents.filter(
      (a) =>
        a.is_active &&
        a.agent_id !== agent.agent_id &&
        a.team_id === agent.team_id
    );
    setTargetAgent(agent);
    setReplacementId(eligible[0]?.agent_id ?? "");
    setIncludeClosed(false);
  }

  async function handleDeactivate(e: React.FormEvent) {
    e.preventDefault();
    if (!targetAgent || !replacementId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/agents/${targetAgent.agent_id}/deactivate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reassign_to_agent_id: replacementId,
          include_closed: includeClosed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to deactivate agent");
        return;
      }
      setTargetAgent(null);
      await refresh();
      showToast(
        `${targetAgent.full_name} deactivated. ${data.reassigned_leads} lead(s) reassigned.`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAgent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: newName,
          email: newEmail,
          phone: newPhone,
          team_id: newTeamId,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to provision agent");
        return;
      }
      setAddOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPhone("");
      setNewPassword("");
      await refresh();
      showToast(`Agent ${newName} created successfully.`);
    } finally {
      setSubmitting(false);
    }
  }

  const eligibleReplacements = targetAgent
    ? agents.filter(
        (a) =>
          a.is_active &&
          a.agent_id !== targetAgent.agent_id &&
          a.team_id === targetAgent.team_id
      )
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Organization & Access
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Team & Agents
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Deactivate departing agents and atomically reassign their leads inside the same division.
          </p>
        </div>

        {(role === "master_admin" || role === "do") ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAddOpen(true);
            }}
            className="crm-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Agent
          </button>
        ) : null}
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

      {agents.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No agents found"
          description="Agents assigned to your division will appear here."
        />
      ) : (
        <div className="crm-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Agent</th>
                  <th className="px-4 py-3.5">Division</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Open / Total</th>
                  <th className="px-4 py-3.5 text-right">Stale (14d+)</th>
                  <th className="px-4 py-3.5 text-right">Issued Actual</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agents.map((agent) => {
                  const canReassign =
                    agent.is_active &&
                    agents.some(
                      (other) =>
                        other.is_active &&
                        other.agent_id !== agent.agent_id &&
                        other.team_id === agent.team_id
                    );
                  return (
                    <tr
                      key={agent.agent_id}
                      className={cn(
                        "hover:bg-emerald-50/30",
                        !agent.is_active && "bg-slate-50/70 opacity-75"
                      )}
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {agent.full_name}
                        </div>
                        <div className="text-xs text-slate-500">{agent.email}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {agent.team_name}
                      </td>
                      <td className="px-4 py-3.5">
                        {agent.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <UserCheck className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {agent.open_leads} / {agent.total_leads}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <span
                          className={cn(
                            "font-semibold",
                            agent.stale_leads > 0 ? "text-amber-700" : "text-slate-500"
                          )}
                        >
                          {agent.stale_leads}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-emerald-700">
                          {formatCurrency(agent.actual_issued_premium)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {agent.achievement_pct}% of target
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {agent.is_active ? (
                          <button
                            type="button"
                            disabled={!canReassign}
                            onClick={() => openDeactivate(agent)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed"
                            title={
                              canReassign
                                ? "Deactivate & reassign leads"
                                : "At least one other active agent in this division is required"
                            }
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Deactivate
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Access revoked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Security note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-600">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
        <div>
          Deactivating an agent immediately revokes their CRM access (enforced via{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
            is_active = true
          </code>{" "}
          in PostgreSQL RLS & server auth checks) and reassigns their active leads to an
          active teammate in the <strong>same DO division</strong> so no cross-DO leak occurs.
        </div>
      </div>

      {/* Deactivate & Reassign Modal */}
      <Modal
        open={Boolean(targetAgent)}
        onClose={() => setTargetAgent(null)}
        title={`Deactivate ${targetAgent?.full_name ?? ""}`}
        subtitle="Select an active teammate in the same division to inherit their leads & pending meetings."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleDeactivate} className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>{targetAgent?.open_leads ?? 0}</strong> open lead(s) will be reassigned
            atomically. Stage history preserves prior ownership.
          </div>

          <div>
            <label className="crm-label" htmlFor="reassign-to">
              Reassign Leads To (Same Division) *
            </label>
            <select
              id="reassign-to"
              required
              className="crm-input"
              value={replacementId}
              onChange={(e) => setReplacementId(e.target.value)}
            >
              {eligibleReplacements.map((a) => (
                <option key={a.agent_id} value={a.agent_id}>
                  {a.full_name} ({a.open_leads} open leads)
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Also reassign closed leads (Policy Issued & Lost)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTargetAgent(null)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !replacementId}
              className="crm-btn-danger"
            >
              {submitting ? "Reassigning..." : "Deactivate & Reassign"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Agent Modal (Master Admin & DO within own team) */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Provision New Insurance Agent"
        subtitle={
          role === "master_admin"
            ? "No public signup — Master Admin creates agent accounts in any division."
            : "No public signup — Development Officer creates agent accounts within their own division."
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateAgent} className="space-y-4">
          <div>
            <label className="crm-label" htmlFor="agent-name">
              Full Name *
            </label>
            <input
              id="agent-name"
              required
              className="crm-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Tanvi Deshpande"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="agent-email">
              Work Email *
            </label>
            <input
              id="agent-email"
              type="email"
              required
              className="crm-input"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="tanvi@leadtrack.demo"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="agent-phone">
              Phone
            </label>
            <input
              id="agent-phone"
              className="crm-input"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="+91 98100 55555"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="agent-team">
              Division (DO Team) *
            </label>
            <select
              id="agent-team"
              required
              disabled={role === "do"}
              className="crm-input"
              value={newTeamId}
              onChange={(e) => setNewTeamId(e.target.value)}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label" htmlFor="agent-pw">
              Initial Password (min 8 chars) *
            </label>
            <input
              id="agent-pw"
              type="password"
              minLength={8}
              required
              className="crm-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="crm-btn-primary">
              {submitting ? "Creating..." : "Create Agent"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
