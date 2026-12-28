"use client";

import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import {
  LEAD_SOURCES,
  LEAD_STAGES,
  POLICY_TYPES,
  type Lead,
  type LeadStage,
  type Profile,
  type Team,
  type UserRole,
} from "@/lib/types";

export function LeadFormModal({
  open,
  onClose,
  onSaved,
  lead,
  role,
  currentUserId,
  teams,
  profiles,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (saved: Lead) => void;
  lead?: Lead | null;
  role: UserRole;
  currentUserId: string;
  teams: Team[];
  profiles: Profile[];
}) {
  const isEdit = Boolean(lead);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [area, setArea] = useState("");
  const [policyType, setPolicyType] = useState<string>(POLICY_TYPES[0]);
  const [source, setSource] = useState<string>(LEAD_SOURCES[0]);
  const [stage, setStage] = useState<LeadStage>("New");
  const [estimatedPremium, setEstimatedPremium] = useState("100000");
  const [issuedPremium, setIssuedPremium] = useState("0");
  const [policyNumber, setPolicyNumber] = useState("");
  const [nextFollowUp, setNextFollowUp] = useState("");
  const [notes, setNotes] = useState("");
  const [stageNote, setStageNote] = useState("");
  const [teamId, setTeamId] = useState("");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAgents = profiles.filter((p) => p.role === "agent" && p.is_active);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStageNote("");
    if (lead) {
      setFullName(lead.full_name);
      setPhone(lead.phone);
      setEmail(lead.email ?? "");
      setCompany(lead.company ?? "");
      setArea(lead.area ?? "");
      setPolicyType(lead.policy_type);
      setSource(lead.source);
      setStage(lead.stage);
      setEstimatedPremium(String(lead.estimated_premium));
      setIssuedPremium(
        String(lead.stage === "Policy Issued" ? lead.issued_premium : lead.estimated_premium)
      );
      setPolicyNumber(lead.policy_number ?? "");
      setNextFollowUp(lead.next_follow_up ?? "");
      setNotes(lead.notes ?? "");
      setTeamId(lead.team_id);
      setAssignedAgentId(lead.assigned_agent_id);
    } else {
      const defaultTeam = teams[0]?.id ?? "";
      const defaultAgent =
        role === "agent"
          ? currentUserId
          : activeAgents.find((a) => !defaultTeam || a.team_id === defaultTeam)?.id ??
            activeAgents[0]?.id ??
            currentUserId;
      setFullName("");
      setPhone("");
      setEmail("");
      setCompany("");
      setArea("");
      setPolicyType(POLICY_TYPES[0]);
      setSource(LEAD_SOURCES[0]);
      setStage("New");
      setEstimatedPremium("100000");
      setIssuedPremium("100000");
      setPolicyNumber("");
      setNextFollowUp("");
      setNotes("");
      setTeamId(defaultTeam);
      setAssignedAgentId(defaultAgent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead]);

  const selectableAgents =
    role === "master_admin" && teamId
      ? activeAgents.filter((a) => a.team_id === teamId)
      : activeAgents;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: fullName,
        phone,
        email,
        company,
        area,
        policy_type: policyType,
        source,
        stage,
        estimated_premium: Number(estimatedPremium),
        issued_premium: stage === "Policy Issued" ? Number(issuedPremium) : 0,
        policy_number: stage === "Policy Issued" ? policyNumber : "",
        next_follow_up: nextFollowUp,
        notes,
      };
      if (isEdit && stageNote.trim()) {
        payload.stage_note = stageNote.trim();
      }
      if (role !== "agent") {
        payload.assigned_agent_id = assignedAgentId;
        if (!isEdit && role === "master_admin") {
          payload.team_id = teamId;
        }
      }

      const res = await fetch(isEdit ? `/api/leads/${lead!.id}` : "/api/leads", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save lead");
        return;
      }
      onSaved(data.lead as Lead);
      onClose();
    } catch {
      setError("Network error while saving lead.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Lead: ${lead?.full_name}` : "Add New Lead"}
      subtitle="Actual premium is recorded only when stage is set to Policy Issued."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="crm-label" htmlFor="lead-name">
              Full Name *
            </label>
            <input
              id="lead-name"
              className="crm-input"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Arjun Mehta"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-phone">
              Phone *
            </label>
            <input
              id="lead-phone"
              className="crm-input"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98100 12345"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-email">
              Email
            </label>
            <input
              id="lead-email"
              type="email"
              className="crm-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prospect@example.com"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-company">
              Company
            </label>
            <input
              id="lead-company"
              className="crm-input"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Optional organization"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-area">
              Area / Locality
            </label>
            <input
              id="lead-area"
              className="crm-input"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g., Connaught Place, Indiranagar"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-policy">
              Policy Type *
            </label>
            <select
              id="lead-policy"
              className="crm-input"
              value={policyType}
              onChange={(e) => setPolicyType(e.target.value)}
            >
              {POLICY_TYPES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-source">
              Lead Source
            </label>
            <select
              id="lead-source"
              className="crm-input"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              {LEAD_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-stage">
              Pipeline Stage
            </label>
            <select
              id="lead-stage"
              className="crm-input"
              value={stage}
              onChange={(e) => setStage(e.target.value as LeadStage)}
            >
              {LEAD_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label" htmlFor="lead-est">
              Estimated Premium (INR) *
            </label>
            <input
              id="lead-est"
              type="number"
              min="0"
              step="100"
              required
              className="crm-input tabular-nums"
              value={estimatedPremium}
              onChange={(e) => setEstimatedPremium(e.target.value)}
            />
          </div>
        </div>

        {/* Strictly conditional Issued Policy fields */}
        {stage === "Policy Issued" ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="crm-label text-emerald-900" htmlFor="lead-issued">
                Actual Issued Premium (INR) *
              </label>
              <input
                id="lead-issued"
                type="number"
                min="0"
                step="100"
                required
                className="crm-input border-emerald-300 tabular-nums"
                value={issuedPremium}
                onChange={(e) => setIssuedPremium(e.target.value)}
              />
            </div>
            <div>
              <label className="crm-label text-emerald-900" htmlFor="lead-polnum">
                Policy Number
              </label>
              <input
                id="lead-polnum"
                className="crm-input border-emerald-300"
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
                placeholder="e.g., LT-N-2026-9921"
              />
            </div>
          </div>
        ) : null}

        {/* Assignment controls for Master Admin / DO */}
        {role !== "agent" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {role === "master_admin" && !isEdit ? (
              <div>
                <label className="crm-label" htmlFor="lead-team">
                  Division (DO Team)
                </label>
                <select
                  id="lead-team"
                  className="crm-input"
                  value={teamId}
                  onChange={(e) => {
                    const nextTeam = e.target.value;
                    setTeamId(nextTeam);
                    const firstInTeam = activeAgents.find((a) => a.team_id === nextTeam);
                    setAssignedAgentId(firstInTeam?.id ?? "");
                  }}
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label className="crm-label" htmlFor="lead-agent">
                Assigned Agent
              </label>
              <select
                id="lead-agent"
                className="crm-input"
                value={assignedAgentId}
                onChange={(e) => setAssignedAgentId(e.target.value)}
                required
              >
                {selectableAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label" htmlFor="lead-followup">
                Next Follow-up Date
              </label>
              <input
                id="lead-followup"
                type="date"
                className="crm-input"
                value={nextFollowUp}
                onChange={(e) => setNextFollowUp(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="crm-label" htmlFor="lead-followup-agent">
              Next Follow-up Date
            </label>
            <input
              id="lead-followup-agent"
              type="date"
              className="crm-input"
              value={nextFollowUp}
              onChange={(e) => setNextFollowUp(e.target.value)}
            />
          </div>
        )}

        {isEdit ? (
          <div>
            <label className="crm-label" htmlFor="lead-stage-note">
              Activity / Stage History Note (optional)
            </label>
            <input
              id="lead-stage-note"
              className="crm-input"
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
              placeholder="Briefly describe the update for the audit timeline..."
            />
          </div>
        ) : null}

        <div>
          <label className="crm-label" htmlFor="lead-notes">
            Notes
          </label>
          <textarea
            id="lead-notes"
            rows={3}
            className="crm-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key requirements, objections, family members covered..."
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="crm-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="crm-btn-primary">
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Lead"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
