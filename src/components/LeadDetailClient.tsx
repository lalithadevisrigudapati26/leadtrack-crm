"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Mail,
  Pencil,
  Phone,
  Trash2,
} from "lucide-react";
import { LeadFormModal } from "./LeadFormModal";
import { Modal } from "./Modal";
import {
  LEAD_STAGES,
  type Lead,
  type LeadStage,
  type LeadStageHistory,
  type MeetingRequest,
  type Profile,
  type Team,
  type UserRole,
} from "@/lib/types";
import {
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  getMeetingStatusBadgeClass,
  getStageBadgeClass,
} from "@/lib/utils";

export function LeadDetailClient({
  initialLead,
  initialHistory,
  initialMeetings,
  role,
  currentUserId,
  teams,
  profiles,
}: {
  initialLead: Lead;
  initialHistory: LeadStageHistory[];
  initialMeetings: MeetingRequest[];
  role: UserRole;
  currentUserId: string;
  teams: Team[];
  profiles: Profile[];
}) {
  const router = useRouter();
  const [lead, setLead] = useState(initialLead);
  const [history, setHistory] = useState(initialHistory);
  const [meetings, setMeetings] = useState(initialMeetings);
  const [editOpen, setEditOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [stageUpdating, setStageUpdating] = useState<string | null>(null);
  const [stageNote, setStageNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Issue policy modal state when transitioning to Policy Issued
  const [issueOpen, setIssueOpen] = useState(false);
  const [issuePremium, setIssuePremium] = useState(String(initialLead.estimated_premium));
  const [issuePolicyNum, setIssuePolicyNum] = useState(initialLead.policy_number ?? "");

  // Meeting form state
  const [meetingFor, setMeetingFor] = useState("");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingAgenda, setMeetingAgenda] = useState("");
  const [meetingSaving, setMeetingSaving] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function reloadDetail() {
    const res = await fetch(`/api/leads/${lead.id}`);
    if (!res.ok) return;
    const data = await res.json();
    setLead(data.lead);
    setHistory(data.history);
    setMeetings(data.meetings);
  }

  async function changeStage(nextStage: LeadStage, extra?: { issued_premium?: number; policy_number?: string }) {
    if (nextStage === lead.stage) return;
    if (nextStage === "Policy Issued" && !extra) {
      setIssuePremium(String(lead.estimated_premium));
      setIssuePolicyNum(lead.policy_number ?? "");
      setIssueOpen(true);
      return;
    }

    setError(null);
    setStageUpdating(nextStage);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage: nextStage,
          stage_note: stageNote.trim() || undefined,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update stage");
        return;
      }
      setStageNote("");
      setIssueOpen(false);
      await reloadDetail();
      showToast(`Stage moved to ${nextStage}.`);
    } finally {
      setStageUpdating(null);
    }
  }

  async function handleRequestMeeting(e: React.FormEvent) {
    e.preventDefault();
    setMeetingSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: lead.id,
          requested_for: meetingFor,
          location: meetingLocation,
          agenda: meetingAgenda,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create meeting request");
        return;
      }
      setMeetingOpen(false);
      setMeetingFor("");
      setMeetingLocation("");
      setMeetingAgenda("");
      await reloadDetail();
      showToast("DO meeting request submitted.");
    } finally {
      setMeetingSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${lead.full_name}" permanently?`)) return;
    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to delete lead");
      return;
    }
    router.push("/leads");
    router.refresh();
  }

  const currentStageIdx = LEAD_STAGES.indexOf(lead.stage);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/leads"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label="Back to leads"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {lead.full_name}
              </h1>
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  getStageBadgeClass(lead.stage)
                )}
              >
                {lead.stage}
              </span>
              {lead.is_stale ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Stale ({lead.days_inactive}d inactive)
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {lead.policy_type} · {lead.agent_name} · {lead.team_name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMeetingOpen(true)}
            className="crm-btn-secondary"
          >
            <CalendarClock className="h-4 w-4 text-emerald-700" />
            Request DO Meeting
          </button>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="crm-btn-primary"
          >
            <Pencil className="h-4 w-4" />
            Edit Lead
          </button>
          {role !== "agent" ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="crm-btn-secondary text-rose-600 hover:bg-rose-50 hover:border-rose-200"
              aria-label="Delete lead"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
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

      {/* Stage Progression Stepper */}
      <div className="crm-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Lead Stage Progression</h2>
            <p className="text-xs text-slate-500">
              Click any stage below to transition and automatically record stage history.
            </p>
          </div>
          <input
            type="text"
            value={stageNote}
            onChange={(e) => setStageNote(e.target.value)}
            placeholder="Optional note for stage change..."
            className="crm-input max-w-xs py-1.5 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {LEAD_STAGES.map((st, idx) => {
            const isCurrent = st === lead.stage;
            const isCompleted =
              lead.stage !== "Lost" && st !== "Lost" && idx < currentStageIdx;
            return (
              <button
                key={st}
                type="button"
                disabled={stageUpdating !== null}
                onClick={() => void changeStage(st)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-xs font-semibold transition",
                  isCurrent
                    ? st === "Lost"
                      ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                      : "border-emerald-700 bg-emerald-600 text-white shadow-sm"
                    : isCompleted
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-800"
                )}
              >
                {stageUpdating === st ? "Updating..." : st}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Lead Profile & Financial Summary */}
        <div className="lg:col-span-5 space-y-5">
          <div className="crm-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Premium & Policy Summary</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Estimated
                </div>
                <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(lead.estimated_premium)}
                </div>
              </div>
              <div
                className={cn(
                  "rounded-xl p-3 border",
                  lead.stage === "Policy Issued"
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-slate-50 border-slate-100"
                )}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  Issued Actual
                </div>
                <div className="mt-1 text-lg font-bold text-emerald-800 tabular-nums">
                  {formatCurrency(lead.stage === "Policy Issued" ? lead.issued_premium : 0)}
                </div>
              </div>
            </div>
            {lead.policy_number ? (
              <div className="flex items-center justify-between text-xs border-t border-slate-100 pt-3">
                <span className="text-slate-500">Policy Number</span>
                <span className="font-mono font-semibold text-emerald-800">
                  {lead.policy_number}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-xs border-t border-slate-100 pt-3">
              <span className="text-slate-500">Source</span>
              <span className="font-medium text-slate-800">{lead.source}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Next Follow-up</span>
              <span className="font-medium text-slate-800">
                {formatDate(lead.next_follow_up)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Last Activity</span>
              <span className="font-medium text-slate-800">
                {formatDateTime(lead.last_activity_at)}
              </span>
            </div>
          </div>

          <div className="crm-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Contact Details</h3>
            <div className="space-y-2.5 text-sm text-slate-700">
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-emerald-600" />
                <span>{lead.phone}</span>
              </div>
              {lead.email ? (
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-emerald-600" />
                  <span className="truncate">{lead.email}</span>
                </div>
              ) : null}
              {lead.company ? (
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  <span>{lead.company}</span>
                </div>
              ) : null}
            </div>
            {lead.notes ? (
              <div className="border-t border-slate-100 pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Notes
                </div>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {lead.notes}
                </p>
              </div>
            ) : null}
          </div>

          <div className="crm-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">DO Meetings</h3>
              <button
                type="button"
                onClick={() => setMeetingOpen(true)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                + Request
              </button>
            </div>
            {meetings.length === 0 ? (
              <p className="text-xs text-slate-500">No meeting requests for this lead yet.</p>
            ) : (
              <div className="space-y-2.5">
                {meetings.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {formatDateTime(m.requested_for)}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase",
                          getMeetingStatusBadgeClass(m.status)
                        )}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{m.agenda}</p>
                    {m.do_notes ? (
                      <p className="mt-1 text-emerald-800 font-medium">DO: {m.do_notes}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Stage History Audit Timeline */}
        <div className="lg:col-span-7">
          <div className="crm-card p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Stage History Timeline</h3>
                <p className="text-xs text-slate-500">
                  Chronological audit log of every pipeline transition & reassignment.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {history.length} events
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-sm text-slate-500">No history events recorded.</p>
            ) : (
              <ol className="relative border-l-2 border-emerald-100 ml-3 space-y-5">
                {history.map((h) => (
                  <li key={h.id} className="ml-6">
                    <span className="absolute -left-[9px] flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 ring-4 ring-white">
                      <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                    </span>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                          {h.event_type === "reassignment" ? (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-800">
                              Reassigned
                            </span>
                          ) : h.event_type === "note" ? (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700">
                              Note
                            </span>
                          ) : (
                            <>
                              {h.from_stage ? (
                                <>
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-0.5 text-[10px]",
                                      getStageBadgeClass(h.from_stage)
                                    )}
                                  >
                                    {h.from_stage}
                                  </span>
                                  <span className="text-slate-400">→</span>
                                </>
                              ) : null}
                              {h.to_stage ? (
                                <span
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 text-[10px]",
                                    getStageBadgeClass(h.to_stage)
                                  )}
                                >
                                  {h.to_stage}
                                </span>
                              ) : null}
                            </>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(h.created_at)}
                        </span>
                      </div>
                      {h.note ? (
                        <p className="mt-2 text-sm text-slate-700">{h.note}</p>
                      ) : null}
                      <p className="mt-1 text-[11px] text-slate-500">
                        Updated by <span className="font-semibold text-slate-700">{h.changed_by_name}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      <LeadFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void reloadDetail();
          showToast("Lead details saved.");
        }}
        lead={lead}
        role={role}
        currentUserId={currentUserId}
        teams={teams}
        profiles={profiles}
      />

      {/* Policy Issued Confirmation Modal */}
      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Confirm Policy Issued"
        subtitle="Only issued policies count toward Actual Premium and monthly targets."
        maxWidth="max-w-md"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void changeStage("Policy Issued", {
              issued_premium: Number(issuePremium),
              policy_number: issuePolicyNum,
            });
          }}
        >
          <div>
            <label className="crm-label" htmlFor="issue-prem">
              Actual Issued Premium (INR) *
            </label>
            <input
              id="issue-prem"
              type="number"
              min="0"
              required
              className="crm-input tabular-nums"
              value={issuePremium}
              onChange={(e) => setIssuePremium(e.target.value)}
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="issue-num">
              Policy Number
            </label>
            <input
              id="issue-num"
              className="crm-input"
              value={issuePolicyNum}
              onChange={(e) => setIssuePolicyNum(e.target.value)}
              placeholder="e.g., LT-N-2026-9901"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIssueOpen(false)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={stageUpdating !== null} className="crm-btn-primary">
              Mark Policy Issued
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Meeting Modal */}
      <Modal
        open={meetingOpen}
        onClose={() => setMeetingOpen(false)}
        title="Request DO Joint Meeting"
        subtitle={`Schedule a Development Officer meeting for ${lead.full_name}.`}
      >
        <form onSubmit={handleRequestMeeting} className="space-y-4">
          <div>
            <label className="crm-label" htmlFor="mtg-when">
              Preferred Date & Time *
            </label>
            <input
              id="mtg-when"
              type="datetime-local"
              required
              className="crm-input"
              value={meetingFor}
              onChange={(e) => setMeetingFor(e.target.value)}
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="mtg-loc">
              Location / Link
            </label>
            <input
              id="mtg-loc"
              className="crm-input"
              value={meetingLocation}
              onChange={(e) => setMeetingLocation(e.target.value)}
              placeholder="Branch office or Google Meet URL"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="mtg-agenda">
              Agenda *
            </label>
            <textarea
              id="mtg-agenda"
              rows={3}
              required
              className="crm-input"
              value={meetingAgenda}
              onChange={(e) => setMeetingAgenda(e.target.value)}
              placeholder="Summarize client goals and why DO support is needed..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMeetingOpen(false)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={meetingSaving} className="crm-btn-primary">
              {meetingSaving ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
