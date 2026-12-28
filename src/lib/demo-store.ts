import crypto from "crypto";
import fs from "fs";
import path from "path";
import { buildInitialDemoDatabase, type DemoDatabase } from "./demo-seed";
import { AppError } from "./errors";
import {
  enrichLeads,
  enrichMeetings,
  buildDashboardSummary,
} from "./analytics";
import type {
  DashboardSummary,
  Lead,
  LeadStage,
  LeadStageHistory,
  MeetingRequest,
  MeetingStatus,
  MonthlyTarget,
  Profile,
  Team,
} from "./types";
import { getCurrentMonthKey, normalizePhoneNumber } from "./utils";
import { matchesLeadFilters, type LeadFilters } from "./lead-filters";

export type { LeadFilters };

const STORE_FILE = path.join(process.cwd(), ".demo-data.json");

const globalForDemo = globalThis as unknown as {
  __leadtrackDemoDb?: DemoDatabase;
};

function loadDb(): DemoDatabase {
  if (globalForDemo.__leadtrackDemoDb) {
    return globalForDemo.__leadtrackDemoDb;
  }
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw) as DemoDatabase;
      if (parsed?.teams?.length && parsed?.profiles?.length) {
        globalForDemo.__leadtrackDemoDb = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed if file cannot be read
  }
  const initial = buildInitialDemoDatabase();
  globalForDemo.__leadtrackDemoDb = initial;
  saveDb(initial);
  return initial;
}

function saveDb(db: DemoDatabase): void {
  globalForDemo.__leadtrackDemoDb = db;
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Read-only filesystem (e.g., serverless preview); keep in memory.
  }
}

export function resetDemoDatabase(): DemoDatabase {
  const initial = buildInitialDemoDatabase();
  saveDb(initial);
  return initial;
}

export function getDemoProfileById(userId: string): Profile | null {
  const db = loadDb();
  const profile = db.profiles.find((p) => p.id === userId && p.is_active);
  return profile ?? null;
}

export function getDemoTeamById(teamId: string | null): Team | null {
  if (!teamId) return null;
  const db = loadDb();
  return db.teams.find((t) => t.id === teamId) ?? null;
}

export function verifyDemoCredentials(email: string, password: string): Profile {
  const db = loadDb();
  const normalized = email.trim().toLowerCase();
  const profile = db.profiles.find((p) => p.email.toLowerCase() === normalized);
  if (!profile) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  if (!profile.is_active) {
    throw new AppError(
      "This account has been deactivated. Contact your DO or Master Admin.",
      403,
      "ACCOUNT_DEACTIVATED"
    );
  }
  const expected = db.passwords[normalized];
  if (!expected || expected !== password) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }
  return profile;
}

function assertActiveActor(actor: Profile): void {
  if (!actor.is_active) {
    throw new AppError("Account is inactive", 403, "ACCOUNT_DEACTIVATED");
  }
}

function canViewLead(actor: Profile, lead: Lead): boolean {
  if (actor.role === "master_admin") return true;
  if (actor.role === "do") return lead.team_id === actor.team_id;
  return lead.team_id === actor.team_id && lead.assigned_agent_id === actor.id;
}

function scopeTeams(actor: Profile, teams: Team[]): Team[] {
  if (actor.role === "master_admin") return teams;
  return teams.filter((t) => t.id === actor.team_id);
}

function scopeProfiles(actor: Profile, profiles: Profile[]): Profile[] {
  if (actor.role === "master_admin") return profiles;
  if (actor.role === "do") return profiles.filter((p) => p.team_id === actor.team_id);
  return profiles.filter((p) => p.id === actor.id);
}

function scopeLeads(actor: Profile, leads: Lead[]): Lead[] {
  return leads.filter((l) => canViewLead(actor, l));
}

function scopeTargets(actor: Profile, targets: MonthlyTarget[]): MonthlyTarget[] {
  if (actor.role === "master_admin") return targets;
  if (actor.role === "do") return targets.filter((t) => t.team_id === actor.team_id);
  return targets.filter((t) => t.team_id === actor.team_id && t.agent_id === actor.id);
}

function scopeMeetings(actor: Profile, meetings: MeetingRequest[]): MeetingRequest[] {
  if (actor.role === "master_admin") return meetings;
  if (actor.role === "do") return meetings.filter((m) => m.team_id === actor.team_id);
  return meetings.filter((m) => m.team_id === actor.team_id && m.agent_id === actor.id);
}

export function demoGetDashboard(actor: Profile, month?: string): DashboardSummary {
  assertActiveActor(actor);
  const db = loadDb();
  const teams = scopeTeams(actor, db.teams);
  const profiles = scopeProfiles(actor, db.profiles);
  const leads = scopeLeads(actor, db.leads);
  const targets = scopeTargets(actor, db.monthly_targets);
  const meetings = scopeMeetings(actor, db.meeting_requests);

  return buildDashboardSummary({
    actor,
    mode: "demo",
    month: month ?? getCurrentMonthKey(),
    teams,
    profiles,
    leads,
    targets,
    meetings,
  });
}

export function demoListTeams(actor: Profile): Team[] {
  assertActiveActor(actor);
  const db = loadDb();
  return scopeTeams(actor, db.teams);
}

export function demoListProfiles(actor: Profile): Profile[] {
  assertActiveActor(actor);
  const db = loadDb();
  return scopeProfiles(actor, db.profiles);
}

export function demoListLeads(actor: Profile, filters: LeadFilters = {}): Lead[] {
  assertActiveActor(actor);
  const db = loadDb();
  let rows = enrichLeads(scopeLeads(actor, db.leads), db.profiles, db.teams);

  if (filters.teamId) {
    if (actor.role !== "master_admin" && filters.teamId !== actor.team_id) {
      throw new AppError(
        "Forbidden: cross-DO access denied",
        403,
        "CROSS_DO_DENIED"
      );
    }
  }
  if (filters.agentId) {
    if (actor.role === "agent" && filters.agentId !== actor.id) {
      throw new AppError(
        "Forbidden: agents can only view their own leads",
        403,
        "FORBIDDEN"
      );
    }
  }

  rows = rows.filter((l) => matchesLeadFilters(l, filters));

  return rows.sort(
    (a, b) =>
      new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime()
  );
}

export function demoGetLeadDetail(
  actor: Profile,
  leadId: string
): { lead: Lead; history: LeadStageHistory[]; meetings: MeetingRequest[] } {
  assertActiveActor(actor);
  const db = loadDb();
  const lead = db.leads.find((l) => l.id === leadId);
  if (!lead) {
    throw new AppError("Lead not found", 404, "NOT_FOUND");
  }
  if (!canViewLead(actor, lead)) {
    throw new AppError(
      "Forbidden: you do not have permission to access this lead",
      403,
      "CROSS_DO_DENIED"
    );
  }
  const enriched = enrichLeads([lead], db.profiles, db.teams)[0]!;
  const history = db.stage_history
    .filter((h) => h.lead_id === lead.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const meetings = enrichMeetings(
    db.meeting_requests.filter((m) => m.lead_id === lead.id),
    db.leads,
    db.profiles,
    db.teams
  ).sort(
    (a, b) =>
      new Date(b.requested_for).getTime() - new Date(a.requested_for).getTime()
  );
  return { lead: enriched, history, meetings };
}

export interface CreateLeadInput {
  full_name: string;
  email?: string;
  phone: string;
  company?: string;
  area?: string;
  policy_type: string;
  estimated_premium: number;
  issued_premium?: number;
  policy_number?: string;
  stage: LeadStage;
  source: string;
  notes?: string;
  next_follow_up?: string;
  assigned_agent_id?: string;
  team_id?: string;
}

export function demoCreateLead(actor: Profile, input: CreateLeadInput): Lead {
  assertActiveActor(actor);
  const db = loadDb();

  let assignedAgentId = actor.id;
  let teamId = actor.team_id ?? "";

  if (actor.role === "agent") {
    if (input.team_id && input.team_id !== actor.team_id) {
      throw new AppError("Forbidden: cannot create lead for another DO team", 403);
    }
    if (input.assigned_agent_id && input.assigned_agent_id !== actor.id) {
      throw new AppError("Forbidden: agents can only create leads assigned to themselves", 403);
    }
    assignedAgentId = actor.id;
    teamId = actor.team_id ?? "";
  } else if (actor.role === "do") {
    if (input.team_id && input.team_id !== actor.team_id) {
      throw new AppError("Forbidden: cross-DO lead creation denied", 403, "CROSS_DO_DENIED");
    }
    teamId = actor.team_id ?? "";
    assignedAgentId = input.assigned_agent_id ?? actor.id;
    const targetAgent = db.profiles.find((p) => p.id === assignedAgentId);
    if (!targetAgent || targetAgent.team_id !== teamId || !targetAgent.is_active) {
      throw new AppError(
        "Assigned agent must be an active member of your DO team",
        403,
        "CROSS_DO_DENIED"
      );
    }
  } else {
    // master_admin
    if (input.assigned_agent_id) {
      const targetAgent = db.profiles.find((p) => p.id === input.assigned_agent_id);
      if (!targetAgent || !targetAgent.team_id) {
        throw new AppError("Invalid assigned agent", 400);
      }
      assignedAgentId = targetAgent.id;
      teamId = targetAgent.team_id;
    } else if (input.team_id) {
      teamId = input.team_id;
      const firstAgent = db.profiles.find(
        (p) => p.team_id === teamId && p.role === "agent" && p.is_active
      );
      if (!firstAgent) throw new AppError("No active agent in selected team", 400);
      assignedAgentId = firstAgent.id;
    } else {
      throw new AppError("Please select a team and assigned agent", 400);
    }
  }

  const normalizedPhone = normalizePhoneNumber(input.phone);
  if (
    normalizedPhone &&
    db.leads.some(
      (l) => l.team_id === teamId && normalizePhoneNumber(l.phone) === normalizedPhone
    )
  ) {
    // Generic message: never reveal another agent's lead details or notes.
    throw new AppError(
      "A lead with this mobile number already exists in your team.",
      409,
      "DUPLICATE_PHONE"
    );
  }

  const now = new Date().toISOString();
  const issuedPremium =
    input.stage === "Policy Issued"
      ? Number(input.issued_premium ?? input.estimated_premium ?? 0)
      : 0;

  const newLead: Lead = {
    id: crypto.randomUUID(),
    team_id: teamId,
    assigned_agent_id: assignedAgentId,
    full_name: input.full_name,
    email: input.email || null,
    phone: input.phone,
    company: input.company || null,
    area: input.area || null,
    policy_type: input.policy_type,
    estimated_premium: Number(input.estimated_premium),
    issued_premium: issuedPremium,
    policy_number: input.stage === "Policy Issued" ? input.policy_number || null : null,
    stage: input.stage,
    source: input.source,
    notes: input.notes || null,
    next_follow_up: input.next_follow_up || null,
    last_activity_at: now,
    created_by: actor.id,
    created_at: now,
    updated_at: now,
  };

  db.leads.unshift(newLead);
  db.stage_history.unshift({
    id: crypto.randomUUID(),
    lead_id: newLead.id,
    team_id: newLead.team_id,
    event_type: "stage_change",
    from_stage: null,
    to_stage: newLead.stage,
    changed_by: actor.id,
    changed_by_name: actor.full_name,
    note: "Lead created",
    created_at: now,
  });

  saveDb(db);
  return enrichLeads([newLead], db.profiles, db.teams)[0]!;
}

export interface UpdateLeadInput extends Partial<CreateLeadInput> {
  stage_note?: string;
}

export function demoUpdateLead(
  actor: Profile,
  leadId: string,
  input: UpdateLeadInput
): Lead {
  assertActiveActor(actor);
  const db = loadDb();
  const idx = db.leads.findIndex((l) => l.id === leadId);
  if (idx === -1) {
    throw new AppError("Lead not found", 404, "NOT_FOUND");
  }
  const existing = db.leads[idx]!;
  if (!canViewLead(actor, existing)) {
    throw new AppError(
      "Forbidden: you cannot modify this lead",
      403,
      "CROSS_DO_DENIED"
    );
  }

  let nextAgentId = existing.assigned_agent_id;
  if (input.assigned_agent_id && input.assigned_agent_id !== existing.assigned_agent_id) {
    if (actor.role === "agent") {
      throw new AppError("Forbidden: agents cannot reassign leads", 403);
    }
    const target = db.profiles.find((p) => p.id === input.assigned_agent_id);
    if (!target || !target.is_active) {
      throw new AppError("Target agent must be active", 400);
    }
    if (actor.role === "do" && target.team_id !== actor.team_id) {
      throw new AppError("Forbidden: cross-DO reassignment denied", 403, "CROSS_DO_DENIED");
    }
    if (target.team_id !== existing.team_id) {
      throw new AppError("Replacement agent must be in the same DO team", 400);
    }
    nextAgentId = target.id;
  }

  const nextStage = input.stage ?? existing.stage;
  const nextEstimated =
    input.estimated_premium !== undefined
      ? Number(input.estimated_premium)
      : existing.estimated_premium;
  // Strictly enforce: issued premium counts ONLY for Policy Issued stage
  const nextIssued =
    nextStage === "Policy Issued"
      ? Number(
          input.issued_premium !== undefined
            ? input.issued_premium
            : existing.issued_premium > 0
              ? existing.issued_premium
              : nextEstimated
        )
      : 0;

  const nextPhone = input.phone ?? existing.phone;
  const normalizedPhone = normalizePhoneNumber(nextPhone);
  if (
    input.phone !== undefined &&
    normalizedPhone &&
    db.leads.some(
      (l) =>
        l.id !== existing.id &&
        l.team_id === existing.team_id &&
        normalizePhoneNumber(l.phone) === normalizedPhone
    )
  ) {
    // Generic message: never reveal another agent's lead details or notes.
    throw new AppError(
      "A lead with this mobile number already exists in your team.",
      409,
      "DUPLICATE_PHONE"
    );
  }

  const now = new Date().toISOString();
  const updated: Lead = {
    ...existing,
    full_name: input.full_name ?? existing.full_name,
    email: input.email !== undefined ? input.email || null : existing.email,
    phone: nextPhone,
    company: input.company !== undefined ? input.company || null : existing.company,
    area: input.area !== undefined ? input.area || null : existing.area ?? null,
    policy_type: input.policy_type ?? existing.policy_type,
    estimated_premium: nextEstimated,
    issued_premium: nextIssued,
    policy_number:
      nextStage === "Policy Issued"
        ? input.policy_number !== undefined
          ? input.policy_number || null
          : existing.policy_number
        : null,
    stage: nextStage,
    source: input.source ?? existing.source,
    notes: input.notes !== undefined ? input.notes || null : existing.notes,
    next_follow_up:
      input.next_follow_up !== undefined
        ? input.next_follow_up || null
        : existing.next_follow_up,
    assigned_agent_id: nextAgentId,
    last_activity_at: now,
    updated_at: now,
  };

  db.leads[idx] = updated;

  if (existing.stage !== nextStage) {
    db.stage_history.unshift({
      id: crypto.randomUUID(),
      lead_id: updated.id,
      team_id: updated.team_id,
      event_type: "stage_change",
      from_stage: existing.stage,
      to_stage: nextStage,
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      note:
        input.stage_note?.trim() ||
        (nextStage === "Policy Issued"
          ? `Policy issued (₹${nextIssued.toLocaleString("en-IN")})`
          : "Stage updated"),
      created_at: now,
    });
  } else if (input.stage_note?.trim()) {
    db.stage_history.unshift({
      id: crypto.randomUUID(),
      lead_id: updated.id,
      team_id: updated.team_id,
      event_type: "note",
      from_stage: null,
      to_stage: null,
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      note: input.stage_note.trim(),
      created_at: now,
    });
  }

  if (existing.assigned_agent_id !== nextAgentId) {
    const oldOwner = db.profiles.find((p) => p.id === existing.assigned_agent_id);
    const newOwner = db.profiles.find((p) => p.id === nextAgentId);
    db.stage_history.unshift({
      id: crypto.randomUUID(),
      lead_id: updated.id,
      team_id: updated.team_id,
      event_type: "reassignment",
      from_stage: null,
      to_stage: null,
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      note: `Lead reassigned from ${oldOwner?.full_name ?? "Previous Agent"} to ${newOwner?.full_name ?? "New Agent"}`,
      created_at: now,
    });
  }

  saveDb(db);
  return enrichLeads([updated], db.profiles, db.teams)[0]!;
}

export function demoDeleteLead(actor: Profile, leadId: string): void {
  assertActiveActor(actor);
  if (actor.role === "agent") {
    throw new AppError("Forbidden: agents cannot delete leads", 403);
  }
  const db = loadDb();
  const existing = db.leads.find((l) => l.id === leadId);
  if (!existing) throw new AppError("Lead not found", 404);
  if (actor.role === "do" && existing.team_id !== actor.team_id) {
    throw new AppError("Forbidden: cross-DO delete denied", 403, "CROSS_DO_DENIED");
  }
  db.leads = db.leads.filter((l) => l.id !== leadId);
  db.stage_history = db.stage_history.filter((h) => h.lead_id !== leadId);
  db.meeting_requests = db.meeting_requests.filter((m) => m.lead_id !== leadId);
  saveDb(db);
}

export function demoListMeetings(actor: Profile): MeetingRequest[] {
  assertActiveActor(actor);
  const db = loadDb();
  return enrichMeetings(
    scopeMeetings(actor, db.meeting_requests),
    db.leads,
    db.profiles,
    db.teams
  ).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function demoCreateMeeting(
  actor: Profile,
  input: { lead_id: string; requested_for: string; location?: string; agenda: string }
): MeetingRequest {
  assertActiveActor(actor);
  const db = loadDb();
  const lead = db.leads.find((l) => l.id === input.lead_id);
  if (!lead) throw new AppError("Lead not found", 404);
  if (!canViewLead(actor, lead)) {
    throw new AppError("Forbidden: cannot request a meeting for this lead", 403, "CROSS_DO_DENIED");
  }
  const doProfile = db.profiles.find((p) => p.team_id === lead.team_id && p.role === "do");
  const now = new Date().toISOString();
  const meeting: MeetingRequest = {
    id: crypto.randomUUID(),
    lead_id: lead.id,
    team_id: lead.team_id,
    agent_id: actor.role === "agent" ? actor.id : lead.assigned_agent_id,
    do_id: doProfile?.id ?? null,
    requested_for: new Date(input.requested_for).toISOString(),
    location: input.location || null,
    agenda: input.agenda,
    status: "pending",
    do_notes: null,
    created_at: now,
    updated_at: now,
  };
  db.meeting_requests.unshift(meeting);
  // Touch lead activity
  const leadIdx = db.leads.findIndex((l) => l.id === lead.id);
  if (leadIdx !== -1) {
    db.leads[leadIdx] = { ...db.leads[leadIdx]!, last_activity_at: now, updated_at: now };
  }
  saveDb(db);
  return enrichMeetings([meeting], db.leads, db.profiles, db.teams)[0]!;
}

export function demoUpdateMeetingStatus(
  actor: Profile,
  meetingId: string,
  status: MeetingStatus,
  doNotes?: string,
  requestedFor?: string
): MeetingRequest {
  assertActiveActor(actor);
  if (actor.role === "agent") {
    throw new AppError("Forbidden: only DO or Master Admin can review meeting requests", 403);
  }
  const db = loadDb();
  const idx = db.meeting_requests.findIndex((m) => m.id === meetingId);
  if (idx === -1) throw new AppError("Meeting request not found", 404);
  const existing = db.meeting_requests[idx]!;
  if (actor.role === "do" && existing.team_id !== actor.team_id) {
    throw new AppError("Forbidden: cross-DO meeting update denied", 403, "CROSS_DO_DENIED");
  }
  let nextRequestedFor = existing.requested_for;
  if (status === "rescheduled") {
    if (!requestedFor) {
      throw new AppError("New date & time is required when rescheduling", 400);
    }
    const parsedDate = new Date(requestedFor);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError("Enter a valid date & time", 400);
    }
    nextRequestedFor = parsedDate.toISOString();
  } else if (requestedFor) {
    const parsedDate = new Date(requestedFor);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError("Enter a valid date & time", 400);
    }
    nextRequestedFor = parsedDate.toISOString();
  }
  const updated: MeetingRequest = {
    ...existing,
    status,
    requested_for: nextRequestedFor,
    do_notes: doNotes !== undefined ? doNotes || null : existing.do_notes,
    updated_at: new Date().toISOString(),
  };
  db.meeting_requests[idx] = updated;
  saveDb(db);
  return enrichMeetings([updated], db.leads, db.profiles, db.teams)[0]!;
}

export function demoListTargets(actor: Profile, month?: string): MonthlyTarget[] {
  assertActiveActor(actor);
  const db = loadDb();
  let rows = scopeTargets(actor, db.monthly_targets);
  if (month) rows = rows.filter((t) => t.month === month);
  return rows;
}

export function demoUpsertTarget(
  actor: Profile,
  input: {
    team_id: string;
    agent_id?: string | null;
    month: string;
    target_premium: number;
    target_policies: number;
  }
): MonthlyTarget {
  assertActiveActor(actor);
  if (actor.role === "agent") {
    throw new AppError("Forbidden: agents cannot modify monthly targets", 403);
  }
  if (actor.role === "do" && input.team_id !== actor.team_id) {
    throw new AppError("Forbidden: cross-DO target update denied", 403, "CROSS_DO_DENIED");
  }
  const db = loadDb();
  const agentId = input.agent_id || null;
  if (agentId) {
    const agent = db.profiles.find((p) => p.id === agentId);
    if (!agent || agent.team_id !== input.team_id) {
      throw new AppError("Agent does not belong to specified team", 400);
    }
  }
  const now = new Date().toISOString();
  const existingIdx = db.monthly_targets.findIndex(
    (t) => t.team_id === input.team_id && t.agent_id === agentId && t.month === input.month
  );
  if (existingIdx !== -1) {
    const updated: MonthlyTarget = {
      ...db.monthly_targets[existingIdx]!,
      target_premium: Number(input.target_premium),
      target_policies: Number(input.target_policies),
      updated_at: now,
    };
    db.monthly_targets[existingIdx] = updated;
    saveDb(db);
    return updated;
  }
  const created: MonthlyTarget = {
    id: crypto.randomUUID(),
    team_id: input.team_id,
    agent_id: agentId,
    month: input.month,
    target_premium: Number(input.target_premium),
    target_policies: Number(input.target_policies),
    created_at: now,
    updated_at: now,
  };
  db.monthly_targets.push(created);
  saveDb(db);
  return created;
}

export function demoDeactivateAndReassignAgent(
  actor: Profile,
  agentId: string,
  reassignToAgentId: string,
  includeClosed: boolean
): { reassigned_leads: number; deactivated_agent_id: string } {
  assertActiveActor(actor);
  if (actor.role === "agent") {
    throw new AppError("Forbidden: only DO or Master Admin can deactivate agents", 403);
  }
  const db = loadDb();
  const targetIdx = db.profiles.findIndex((p) => p.id === agentId && p.role === "agent");
  if (targetIdx === -1) throw new AppError("Agent not found", 404);
  const target = db.profiles[targetIdx]!;

  if (actor.role === "do" && target.team_id !== actor.team_id) {
    throw new AppError("Forbidden: cannot deactivate an agent in another DO team", 403, "CROSS_DO_DENIED");
  }
  if (agentId === reassignToAgentId) {
    throw new AppError("Replacement agent must be different from deactivated agent", 400);
  }
  const replacement = db.profiles.find(
    (p) => p.id === reassignToAgentId && p.role === "agent" && p.is_active
  );
  if (!replacement) {
    throw new AppError("Replacement agent must be an active agent", 400);
  }
  if (replacement.team_id !== target.team_id) {
    throw new AppError("Replacement agent must belong to the same DO team", 403, "CROSS_DO_DENIED");
  }

  const now = new Date().toISOString();
  let count = 0;
  db.leads = db.leads.map((lead) => {
    if (lead.assigned_agent_id !== agentId) return lead;
    if (!includeClosed && (lead.stage === "Policy Issued" || lead.stage === "Lost")) {
      return lead;
    }
    count += 1;
    db.stage_history.unshift({
      id: crypto.randomUUID(),
      lead_id: lead.id,
      team_id: lead.team_id,
      event_type: "reassignment",
      from_stage: null,
      to_stage: null,
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      note: `Lead reassigned from ${target.full_name} to ${replacement.full_name} (agent deactivated)`,
      created_at: now,
    });
    return {
      ...lead,
      assigned_agent_id: reassignToAgentId,
      updated_at: now,
    };
  });

  db.meeting_requests = db.meeting_requests.map((m) =>
    m.agent_id === agentId &&
    (m.status === "pending" || m.status === "approved" || m.status === "rescheduled")
      ? { ...m, agent_id: reassignToAgentId, updated_at: now }
      : m
  );

  db.profiles[targetIdx] = { ...target, is_active: false, updated_at: now };
  saveDb(db);
  return { reassigned_leads: count, deactivated_agent_id: agentId };
}

export function demoCreateAgent(
  actor: Profile,
  input: {
    full_name: string;
    email: string;
    phone?: string;
    team_id: string;
    password: string;
  }
): Profile {
  assertActiveActor(actor);
  if (actor.role === "agent") {
    throw new AppError(
      "Forbidden: only Master Admin or Development Officer can create agent accounts",
      403
    );
  }
  const db = loadDb();
  let targetTeamId = input.team_id;
  if (actor.role === "do") {
    if (!actor.team_id) {
      throw new AppError("DO account is not assigned to a team", 403);
    }
    if (input.team_id && input.team_id !== actor.team_id) {
      throw new AppError(
        "Forbidden: DOs can only create agents within their own team",
        403,
        "CROSS_DO_DENIED"
      );
    }
    targetTeamId = actor.team_id;
  }
  const normalized = input.email.trim().toLowerCase();
  if (db.profiles.some((p) => p.email.toLowerCase() === normalized)) {
    throw new AppError("A user with this email already exists", 409);
  }
  const team = db.teams.find((t) => t.id === targetTeamId);
  if (!team) throw new AppError("Selected DO team not found", 404);
  const now = new Date().toISOString();
  const profile: Profile = {
    id: crypto.randomUUID(),
    email: normalized,
    full_name: input.full_name,
    role: "agent",
    team_id: targetTeamId,
    phone: input.phone || null,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  db.profiles.push(profile);
  db.passwords[normalized] = input.password;
  saveDb(db);
  return profile;
}
