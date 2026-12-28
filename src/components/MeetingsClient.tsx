"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  CheckCheck,
  MapPin,
  Plus,
  X,
} from "lucide-react";
import { Modal } from "./Modal";
import { EmptyState } from "./EmptyState";
import type { Lead, MeetingRequest, MeetingStatus, UserRole } from "@/lib/types";
import { cn, formatDateTime, getMeetingStatusBadgeClass } from "@/lib/utils";

export function MeetingsClient({
  initialMeetings,
  leads,
  role,
}: {
  initialMeetings: MeetingRequest[];
  leads: Lead[];
  role: UserRole;
}) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [leadId, setLeadId] = useState(leads[0]?.id ?? "");
  const [requestedFor, setRequestedFor] = useState("");
  const [location, setLocation] = useState("");
  const [agenda, setAgenda] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewMeeting, setReviewMeeting] = useState<MeetingRequest | null>(null);
  const [reviewStatus, setReviewStatus] = useState<MeetingStatus>("approved");
  const [reviewRequestedFor, setReviewRequestedFor] = useState("");
  const [doNotes, setDoNotes] = useState("");

  const filtered = useMemo(
    () =>
      statusFilter === "all"
        ? meetings
        : meetings.filter((m) => m.status === statusFilter),
    [meetings, statusFilter]
  );

  async function refresh() {
    const res = await fetch("/api/meetings");
    if (res.ok) {
      const data = await res.json();
      setMeetings(data.meetings);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: leadId,
          requested_for: requestedFor,
          location,
          agenda,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create meeting request");
        return;
      }
      setCreateOpen(false);
      setRequestedFor("");
      setLocation("");
      setAgenda("");
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewMeeting) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        status: reviewStatus,
        do_notes: doNotes,
      };
      if (reviewStatus === "rescheduled") {
        payload.requested_for = reviewRequestedFor;
      }
      const res = await fetch(`/api/meetings/${reviewMeeting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update meeting status");
        return;
      }
      setReviewMeeting(null);
      setReviewRequestedFor("");
      setDoNotes("");
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Field Collaboration
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Meeting Requests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Coordinate joint Development Officer & client sessions across your pipeline.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={leads.length === 0}
          className="crm-btn-primary"
        >
          <Plus className="h-4 w-4" />
          Request Meeting
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(["all", "pending", "approved", "rescheduled", "completed", "rejected"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition",
              statusFilter === st
                ? "border-emerald-700 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            {st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No meeting requests found"
          description={
            statusFilter === "all"
              ? "Request a joint DO meeting from here or from any lead detail page."
              : `There are currently no ${statusFilter} meeting requests.`
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((m) => (
            <div key={m.id} className="crm-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link
                    href={`/leads/${m.lead_id}`}
                    className="text-base font-bold text-slate-900 hover:text-emerald-700"
                  >
                    {m.lead_name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Agent: {m.agent_name}
                    {role === "master_admin" ? ` · ${m.team_name}` : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase",
                    getMeetingStatusBadgeClass(m.status)
                  )}
                >
                  {m.status}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <CalendarClock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{formatDateTime(m.requested_for)}</span>
                </div>
                {m.location ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{m.location}</span>
                  </div>
                ) : null}
              </div>

              <p className="text-sm text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                {m.agenda}
              </p>

              {m.do_notes ? (
                <div className="text-xs text-emerald-900 bg-emerald-50 rounded-xl px-3 py-2 border border-emerald-100">
                  <span className="font-semibold">DO Note:</span> {m.do_notes}
                </div>
              ) : null}

              {role !== "agent" ? (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  {m.status === "pending" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewMeeting(m);
                          setReviewStatus("approved");
                          setReviewRequestedFor("");
                          setDoNotes(m.do_notes ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewMeeting(m);
                          setReviewStatus("rescheduled");
                          setReviewRequestedFor(m.requested_for.slice(0, 16));
                          setDoNotes(m.do_notes ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewMeeting(m);
                          setReviewStatus("rejected");
                          setReviewRequestedFor("");
                          setDoNotes(m.do_notes ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  ) : m.status === "approved" || m.status === "rescheduled" ? (
                    <>
                      {m.status === "rescheduled" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewMeeting(m);
                            setReviewStatus("approved");
                            setReviewRequestedFor("");
                            setDoNotes(m.do_notes ?? "");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" /> Approve
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setReviewMeeting(m);
                          setReviewStatus("rescheduled");
                          setReviewRequestedFor(m.requested_for.slice(0, 16));
                          setDoNotes(m.do_notes ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewMeeting(m);
                          setReviewStatus("completed");
                          setReviewRequestedFor("");
                          setDoNotes(m.do_notes ?? "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Mark Completed
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* New Meeting Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Request DO Joint Meeting"
        subtitle="Select a lead from your pipeline and propose a time."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="crm-label" htmlFor="new-mtg-lead">
              Lead *
            </label>
            <select
              id="new-mtg-lead"
              className="crm-input"
              required
              value={leadId}
              onChange={(e) => setLeadId(e.target.value)}
            >
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name} — {l.policy_type} ({l.stage})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label" htmlFor="new-mtg-time">
              Date & Time *
            </label>
            <input
              id="new-mtg-time"
              type="datetime-local"
              required
              className="crm-input"
              value={requestedFor}
              onChange={(e) => setRequestedFor(e.target.value)}
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="new-mtg-loc">
              Location / Video Link
            </label>
            <input
              id="new-mtg-loc"
              className="crm-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Branch office or Google Meet URL"
            />
          </div>
          <div>
            <label className="crm-label" htmlFor="new-mtg-agenda">
              Agenda *
            </label>
            <textarea
              id="new-mtg-agenda"
              rows={3}
              required
              className="crm-input"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Discussion goals and policy rider questions..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="crm-btn-primary">
              {saving ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={Boolean(reviewMeeting)}
        onClose={() => setReviewMeeting(null)}
        title={`Update Meeting Status: ${reviewStatus.toUpperCase()}`}
        subtitle={reviewMeeting?.lead_name}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReview} className="space-y-4">
          {reviewStatus === "rescheduled" ? (
            <div>
              <label className="crm-label" htmlFor="reschedule-when">
                New Date & Time *
              </label>
              <input
                id="reschedule-when"
                type="datetime-local"
                required
                className="crm-input"
                value={reviewRequestedFor}
                onChange={(e) => setReviewRequestedFor(e.target.value)}
              />
            </div>
          ) : null}
          <div>
            <label className="crm-label" htmlFor="do-notes">
              {reviewStatus === "rejected" ? "Reason / DO Notes" : "DO Notes / Instructions"}
            </label>
            <textarea
              id="do-notes"
              rows={3}
              className="crm-input"
              value={doNotes}
              onChange={(e) => setDoNotes(e.target.value)}
              placeholder="Add confirmation details, prep notes, or outcome..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviewMeeting(null)}
              className="crm-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="crm-btn-primary">
              {saving ? "Saving..." : "Confirm Update"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
