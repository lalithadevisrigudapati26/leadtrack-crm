import { buildDashboardSummary, enrichLeads, enrichMeetings } from "./analytics";
import {
  demoCreateAgent,
  demoCreateLead,
  demoCreateMeeting,
  demoDeactivateAndReassignAgent,
  demoDeleteLead,
  demoGetDashboard,
  demoGetLeadDetail,
  demoListLeads,
  demoListMeetings,
  demoListProfiles,
  demoListTargets,
  demoListTeams,
  demoUpdateLead,
  demoUpdateMeetingStatus,
  demoUpsertTarget,
  type CreateLeadInput,
  type UpdateLeadInput,
} from "./demo-store";
import { matchesLeadFilters, type LeadFilters } from "./lead-filters";
import { getDataMode, hasServiceRoleKey } from "./env";
import { AppError } from "./errors";
import { createSupabaseAdminClient } from "./supabase/admin";
import { createSupabaseServerClient } from "./supabase/server";
import type {
  DashboardSummary,
  Lead,
  LeadStageHistory,
  MeetingRequest,
  MeetingStatus,
  MonthlyTarget,
  Profile,
  Team,
} from "./types";
import { getCurrentMonthKey } from "./utils";

function handleSupabaseError(error: { message: string; code?: string } | null): never {
  const msg = error?.message ?? "Database error";
  if (
    error?.code === "23505" &&
    /leads_team_phone_norm_uidx|phone/i.test(msg)
  ) {
    // Generic message: never reveal another agent's lead details or notes.
    throw new AppError(
      "A lead with this mobile number already exists in your team.",
      409,
      "DUPLICATE_PHONE"
    );
  }
  if (error?.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    throw new AppError(`Forbidden: ${msg}`, 403, "RLS_DENIED");
  }
  if (error?.code === "PGRST116" || /not found/i.test(msg)) {
    throw new AppError("Record not found or access denied", 404, "NOT_FOUND");
  }
  throw new AppError(msg, 400, error?.code ?? "DB_ERROR");
}

export async function repoGetDashboard(
  actor: Profile,
  month?: string
): Promise<DashboardSummary> {
  if (getDataMode() === "demo") return demoGetDashboard(actor, month);

  const supabase = await createSupabaseServerClient();
  const [teamsRes, profilesRes, leadsRes, targetsRes, meetingsRes] = await Promise.all([
    supabase.from("teams").select("*"),
    supabase.from("profiles").select("*"),
    supabase.from("leads").select("*"),
    supabase.from("monthly_targets").select("*"),
    supabase.from("meeting_requests").select("*"),
  ]);

  if (teamsRes.error) handleSupabaseError(teamsRes.error);
  if (profilesRes.error) handleSupabaseError(profilesRes.error);
  if (leadsRes.error) handleSupabaseError(leadsRes.error);
  if (targetsRes.error) handleSupabaseError(targetsRes.error);
  if (meetingsRes.error) handleSupabaseError(meetingsRes.error);

  return buildDashboardSummary({
    actor,
    mode: "supabase",
    month: month ?? getCurrentMonthKey(),
    teams: (teamsRes.data ?? []) as Team[],
    profiles: (profilesRes.data ?? []) as Profile[],
    leads: (leadsRes.data ?? []) as Lead[],
    targets: (targetsRes.data ?? []) as MonthlyTarget[],
    meetings: (meetingsRes.data ?? []) as MeetingRequest[],
  });
}

export async function repoListTeams(actor: Profile): Promise<Team[]> {
  if (getDataMode() === "demo") return demoListTeams(actor);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("teams").select("*").order("name");
  if (error) handleSupabaseError(error);
  return (data ?? []) as Team[];
}

export async function repoListProfiles(actor: Profile): Promise<Profile[]> {
  if (getDataMode() === "demo") return demoListProfiles(actor);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("*").order("full_name");
  if (error) handleSupabaseError(error);
  return (data ?? []) as Profile[];
}

export async function repoListLeads(
  actor: Profile,
  filters: LeadFilters = {}
): Promise<Lead[]> {
  if (getDataMode() === "demo") return demoListLeads(actor, filters);

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("leads")
    .select("*")
    .order("last_activity_at", { ascending: false });

  if (filters.teamId) query = query.eq("team_id", filters.teamId);
  if (filters.agentId) query = query.eq("assigned_agent_id", filters.agentId);
  if (filters.stage && filters.stage !== "all") query = query.eq("stage", filters.stage);
  if (filters.product && filters.product !== "all") query = query.eq("policy_type", filters.product);
  if (filters.source && filters.source !== "all") query = query.eq("source", filters.source);
  if (filters.area && filters.area !== "all") query = query.ilike("area", filters.area);

  const [leadsRes, profilesRes, teamsRes] = await Promise.all([
    query,
    supabase.from("profiles").select("*"),
    supabase.from("teams").select("*"),
  ]);
  if (leadsRes.error) handleSupabaseError(leadsRes.error);

  const rows = enrichLeads(
    (leadsRes.data ?? []) as Lead[],
    (profilesRes.data ?? []) as Profile[],
    (teamsRes.data ?? []) as Team[]
  ).filter((lead) => matchesLeadFilters(lead, filters));
  return rows;
}

export async function repoGetLeadDetail(
  actor: Profile,
  leadId: string
): Promise<{ lead: Lead; history: LeadStageHistory[]; meetings: MeetingRequest[] }> {
  if (getDataMode() === "demo") return demoGetLeadDetail(actor, leadId);

  const supabase = await createSupabaseServerClient();
  const [leadRes, historyRes, meetingsRes, profilesRes, teamsRes] = await Promise.all([
    supabase.from("leads").select("*").eq("id", leadId).single(),
    supabase
      .from("lead_stage_history")
      .select("*")
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false }),
    supabase
      .from("meeting_requests")
      .select("*")
      .eq("lead_id", leadId)
      .order("requested_for", { ascending: false }),
    supabase.from("profiles").select("*"),
    supabase.from("teams").select("*"),
  ]);

  if (leadRes.error || !leadRes.data) {
    throw new AppError("Lead not found or access denied", 404, "NOT_FOUND");
  }
  const profiles = (profilesRes.data ?? []) as Profile[];
  const teams = (teamsRes.data ?? []) as Team[];
  const lead = enrichLeads([leadRes.data as Lead], profiles, teams)[0]!;
  const meetings = enrichMeetings(
    (meetingsRes.data ?? []) as MeetingRequest[],
    [lead],
    profiles,
    teams
  );
  return {
    lead,
    history: (historyRes.data ?? []) as LeadStageHistory[],
    meetings,
  };
}

export async function repoCreateLead(
  actor: Profile,
  input: CreateLeadInput
): Promise<Lead> {
  if (getDataMode() === "demo") return demoCreateLead(actor, input);

  const supabase = await createSupabaseServerClient();
  const assigned_agent_id =
    actor.role === "agent" ? actor.id : input.assigned_agent_id ?? actor.id;
  const team_id =
    actor.role === "master_admin" ? input.team_id : actor.team_id;

  if (!team_id) {
    throw new AppError("Team is required to create a lead", 400);
  }

  const issued_premium =
    input.stage === "Policy Issued"
      ? Number(input.issued_premium ?? input.estimated_premium ?? 0)
      : 0;

  const { data, error } = await supabase
    .from("leads")
    .insert({
      team_id,
      assigned_agent_id,
      full_name: input.full_name,
      email: input.email || null,
      phone: input.phone,
      company: input.company || null,
      area: input.area || null,
      policy_type: input.policy_type,
      estimated_premium: Number(input.estimated_premium),
      issued_premium,
      policy_number: input.stage === "Policy Issued" ? input.policy_number || null : null,
      stage: input.stage,
      source: input.source,
      notes: input.notes || null,
      next_follow_up: input.next_follow_up || null,
      created_by: actor.id,
    })
    .select("*")
    .single();

  if (error) handleSupabaseError(error);
  return data as Lead;
}

export async function repoUpdateLead(
  actor: Profile,
  leadId: string,
  input: UpdateLeadInput
): Promise<Lead> {
  if (getDataMode() === "demo") return demoUpdateLead(actor, leadId, input);

  const supabase = await createSupabaseServerClient();
  const payload: Record<string, unknown> = {};
  if (input.full_name !== undefined) payload.full_name = input.full_name;
  if (input.email !== undefined) payload.email = input.email || null;
  if (input.phone !== undefined) payload.phone = input.phone;
  if (input.company !== undefined) payload.company = input.company || null;
  if (input.area !== undefined) payload.area = input.area || null;
  if (input.policy_type !== undefined) payload.policy_type = input.policy_type;
  if (input.estimated_premium !== undefined)
    payload.estimated_premium = Number(input.estimated_premium);
  if (input.stage !== undefined) payload.stage = input.stage;
  if (input.issued_premium !== undefined)
    payload.issued_premium =
      input.stage === "Policy Issued" ? Number(input.issued_premium) : 0;
  if (input.policy_number !== undefined)
    payload.policy_number = input.policy_number || null;
  if (input.source !== undefined) payload.source = input.source;
  if (input.notes !== undefined) payload.notes = input.notes || null;
  if (input.next_follow_up !== undefined)
    payload.next_follow_up = input.next_follow_up || null;
  if (input.assigned_agent_id !== undefined && actor.role !== "agent") {
    payload.assigned_agent_id = input.assigned_agent_id;
  }

  const { data, error } = await supabase
    .from("leads")
    .update(payload)
    .eq("id", leadId)
    .select("*")
    .single();
  if (error) handleSupabaseError(error);

  // Note: stage_change and reassignment audit rows are recorded exclusively by
  // PostgreSQL trigger trg_leads_stage_history (migration 006) to prevent duplicates.
  // App code only inserts note-only entries here.
  if (input.stage_note?.trim() && data) {
    await supabase.from("lead_stage_history").insert({
      lead_id: data.id,
      team_id: data.team_id,
      event_type: "note",
      from_stage: null,
      to_stage: null,
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      note: input.stage_note.trim(),
    });
  }

  return data as Lead;
}

export async function repoDeleteLead(actor: Profile, leadId: string): Promise<void> {
  if (getDataMode() === "demo") return demoDeleteLead(actor, leadId);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("leads").delete().eq("id", leadId);
  if (error) handleSupabaseError(error);
}

export async function repoListMeetings(actor: Profile): Promise<MeetingRequest[]> {
  if (getDataMode() === "demo") return demoListMeetings(actor);
  const supabase = await createSupabaseServerClient();
  const [mRes, lRes, pRes, tRes] = await Promise.all([
    supabase.from("meeting_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("leads").select("*"),
    supabase.from("profiles").select("*"),
    supabase.from("teams").select("*"),
  ]);
  if (mRes.error) handleSupabaseError(mRes.error);
  return enrichMeetings(
    (mRes.data ?? []) as MeetingRequest[],
    (lRes.data ?? []) as Lead[],
    (pRes.data ?? []) as Profile[],
    (tRes.data ?? []) as Team[]
  );
}

export async function repoCreateMeeting(
  actor: Profile,
  input: { lead_id: string; requested_for: string; location?: string; agenda: string }
): Promise<MeetingRequest> {
  if (getDataMode() === "demo") return demoCreateMeeting(actor, input);
  const supabase = await createSupabaseServerClient();
  const { data: lead, error: lErr } = await supabase
    .from("leads")
    .select("*")
    .eq("id", input.lead_id)
    .single();
  if (lErr || !lead) throw new AppError("Lead not found or access denied", 404);

  const { data, error } = await supabase
    .from("meeting_requests")
    .insert({
      lead_id: lead.id,
      team_id: lead.team_id,
      agent_id: actor.role === "agent" ? actor.id : lead.assigned_agent_id,
      requested_for: new Date(input.requested_for).toISOString(),
      location: input.location || null,
      agenda: input.agenda,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) handleSupabaseError(error);
  return data as MeetingRequest;
}

export async function repoUpdateMeetingStatus(
  actor: Profile,
  meetingId: string,
  status: MeetingStatus,
  doNotes?: string,
  requestedFor?: string
): Promise<MeetingRequest> {
  if (getDataMode() === "demo")
    return demoUpdateMeetingStatus(actor, meetingId, status, doNotes, requestedFor);
  const supabase = await createSupabaseServerClient();
  const payload: Record<string, unknown> = {
    status,
    do_notes: doNotes || null,
  };
  if (requestedFor) {
    payload.requested_for = new Date(requestedFor).toISOString();
  }
  const { data, error } = await supabase
    .from("meeting_requests")
    .update(payload)
    .eq("id", meetingId)
    .select("*")
    .single();
  if (error) handleSupabaseError(error);
  return data as MeetingRequest;
}

export async function repoListTargets(
  actor: Profile,
  month?: string
): Promise<MonthlyTarget[]> {
  if (getDataMode() === "demo") return demoListTargets(actor, month);
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("monthly_targets").select("*");
  if (month) query = query.eq("month", month);
  const { data, error } = await query;
  if (error) handleSupabaseError(error);
  return (data ?? []) as MonthlyTarget[];
}

export async function repoUpsertTarget(
  actor: Profile,
  input: {
    team_id: string;
    agent_id?: string | null;
    month: string;
    target_premium: number;
    target_policies: number;
  }
): Promise<MonthlyTarget> {
  if (getDataMode() === "demo") return demoUpsertTarget(actor, input);
  const supabase = await createSupabaseServerClient();
  const agentId = input.agent_id || null;

  let existingQuery = supabase
    .from("monthly_targets")
    .select("*")
    .eq("team_id", input.team_id)
    .eq("month", input.month);
  existingQuery = agentId
    ? existingQuery.eq("agent_id", agentId)
    : existingQuery.is("agent_id", null);

  const { data: existing } = await existingQuery.maybeSingle();
  if (existing) {
    const { data, error } = await supabase
      .from("monthly_targets")
      .update({
        target_premium: Number(input.target_premium),
        target_policies: Number(input.target_policies),
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) handleSupabaseError(error);
    return data as MonthlyTarget;
  }

  const { data, error } = await supabase
    .from("monthly_targets")
    .insert({
      team_id: input.team_id,
      agent_id: agentId,
      month: input.month,
      target_premium: Number(input.target_premium),
      target_policies: Number(input.target_policies),
    })
    .select("*")
    .single();
  if (error) handleSupabaseError(error);
  return data as MonthlyTarget;
}

export async function repoDeactivateAndReassignAgent(
  actor: Profile,
  agentId: string,
  reassignToAgentId: string,
  includeClosed: boolean
): Promise<{ reassigned_leads: number; deactivated_agent_id: string }> {
  if (getDataMode() === "demo") {
    return demoDeactivateAndReassignAgent(
      actor,
      agentId,
      reassignToAgentId,
      includeClosed
    );
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("deactivate_and_reassign_agent", {
    p_agent_id: agentId,
    p_reassign_to_agent_id: reassignToAgentId,
    p_include_closed: includeClosed,
  });
  if (error) handleSupabaseError(error);
  return {
    reassigned_leads: Number(data ?? 0),
    deactivated_agent_id: agentId,
  };
}

export async function repoCreateAgent(
  actor: Profile,
  input: {
    full_name: string;
    email: string;
    phone?: string;
    team_id: string;
    password: string;
  }
): Promise<Profile> {
  if (actor.role === "agent") {
    throw new AppError(
      "Forbidden: only Master Admin or Development Officer can create agent accounts",
      403
    );
  }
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
  if (getDataMode() === "demo") {
    return demoCreateAgent(actor, { ...input, team_id: targetTeamId });
  }

  if (!hasServiceRoleKey()) {
    throw new AppError(
      "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
      500
    );
  }
  const admin = createSupabaseAdminClient();
  const { data: createdUser, error: authErr } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.full_name },
  });
  if (authErr || !createdUser.user) {
    throw new AppError(authErr?.message ?? "Failed to create Auth user", 400);
  }
  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: createdUser.user.id,
      email: input.email.toLowerCase(),
      full_name: input.full_name,
      role: "agent",
      team_id: targetTeamId,
      phone: input.phone || null,
      is_active: true,
    })
    .select("*")
    .single();
  if (profErr) {
    await admin.auth.admin.deleteUser(createdUser.user.id);
    throw new AppError(profErr.message, 400);
  }
  return profile as Profile;
}
