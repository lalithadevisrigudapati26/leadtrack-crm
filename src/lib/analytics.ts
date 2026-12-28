import {
  LEAD_STAGES,
  type AgentPerformanceRow,
  type DashboardSummary,
  type Lead,
  type MeetingRequest,
  type MonthlyTarget,
  type Profile,
  type TargetVsActualSummary,
  type Team,
  type TeamPerformanceRow,
} from "./types";
import {
  computeAchievementPct,
  formatShortMonth,
  getCurrentMonthKey,
  getDaysInactive,
  getIstMonthKey,
  getRecentMonthKeys,
  isLeadStale,
} from "./utils";

function monthFromIso(iso: string): string {
  return getIstMonthKey(iso);
}

export function enrichLeads(
  leads: Lead[],
  profiles: Profile[],
  teams: Team[],
  now: Date = new Date()
): Lead[] {
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  return leads.map((lead) => ({
    ...lead,
    agent_name: profileMap.get(lead.assigned_agent_id)?.full_name ?? "Unknown Agent",
    team_name: teamMap.get(lead.team_id)?.name ?? "Unknown Division",
    is_stale: isLeadStale(lead, now),
    days_inactive: getDaysInactive(lead.last_activity_at, now),
  }));
}

export function enrichMeetings(
  meetings: MeetingRequest[],
  leads: Lead[],
  profiles: Profile[],
  teams: Team[]
): MeetingRequest[] {
  const leadMap = new Map(leads.map((l) => [l.id, l]));
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  return meetings.map((m) => {
    const lead = leadMap.get(m.lead_id);
    return {
      ...m,
      lead_name: lead?.full_name ?? "Unknown Lead",
      lead_phone: lead?.phone ?? "",
      lead_policy_type: lead?.policy_type ?? "",
      agent_name: profileMap.get(m.agent_id)?.full_name ?? "Unknown Agent",
      team_name: teamMap.get(m.team_id)?.name ?? "Unknown Division",
    };
  });
}

/**
 * Computes Target vs Actual strictly counting ONLY leads in stage === 'Policy Issued'
 * whose updated/last_activity date falls in the target month.
 */
export function computeTargetVsActual(
  scopedLeads: Lead[],
  scopedTargets: MonthlyTarget[],
  actor: Profile,
  month: string
): TargetVsActualSummary {
  let target_premium = 0;
  let target_policies = 0;

  if (actor.role === "agent") {
    const t = scopedTargets.find((x) => x.month === month && x.agent_id === actor.id);
    target_premium = Number(t?.target_premium ?? 0);
    target_policies = Number(t?.target_policies ?? 0);
  } else if (actor.role === "do") {
    const teamTarget = scopedTargets.find(
      (x) => x.month === month && x.team_id === actor.team_id && x.agent_id === null
    );
    if (teamTarget) {
      target_premium = Number(teamTarget.target_premium);
      target_policies = Number(teamTarget.target_policies);
    } else {
      const agentSum = scopedTargets.filter(
        (x) => x.month === month && x.team_id === actor.team_id && x.agent_id !== null
      );
      target_premium = agentSum.reduce((s, t) => s + Number(t.target_premium), 0);
      target_policies = agentSum.reduce((s, t) => s + Number(t.target_policies), 0);
    }
  } else {
    // master_admin: sum team-level targets across all teams
    const teamTargets = scopedTargets.filter((x) => x.month === month && x.agent_id === null);
    target_premium = teamTargets.reduce((s, t) => s + Number(t.target_premium), 0);
    target_policies = teamTargets.reduce((s, t) => s + Number(t.target_policies), 0);
  }

  const issuedInMonth = scopedLeads.filter(
    (l) => l.stage === "Policy Issued" && monthFromIso(l.last_activity_at) === month
  );

  // Strictly count ONLY Policy Issued leads
  const actual_issued_premium = issuedInMonth.reduce(
    (s, l) => s + Number(l.issued_premium || 0),
    0
  );
  const issued_policies = issuedInMonth.length;

  const pipeline_estimated_premium = scopedLeads
    .filter((l) => l.stage !== "Policy Issued" && l.stage !== "Lost")
    .reduce((s, l) => s + Number(l.estimated_premium || 0), 0);

  const achievement_pct = computeAchievementPct(actual_issued_premium, target_premium);
  const policy_achievement_pct = computeAchievementPct(issued_policies, target_policies);

  return {
    month,
    target_premium,
    actual_issued_premium,
    pipeline_estimated_premium,
    target_policies,
    issued_policies,
    achievement_pct,
    policy_achievement_pct,
    gap_premium: Math.max(0, target_premium - actual_issued_premium),
  };
}

export function buildDashboardSummary(params: {
  actor: Profile;
  mode: "supabase" | "demo";
  month?: string;
  teams: Team[];
  profiles: Profile[];
  leads: Lead[];
  targets: MonthlyTarget[];
  meetings: MeetingRequest[];
}): DashboardSummary {
  const { actor, mode, teams, profiles, leads, targets, meetings } = params;
  const month = params.month ?? getCurrentMonthKey();
  const now = new Date();
  const enrichedLeads = enrichLeads(leads, profiles, teams, now);

  const target = computeTargetVsActual(enrichedLeads, targets, actor, month);

  const open_leads = enrichedLeads.filter(
    (l) => l.stage !== "Policy Issued" && l.stage !== "Lost"
  ).length;
  const lost_leads = enrichedLeads.filter((l) => l.stage === "Lost").length;
  const total_issued_all_time = enrichedLeads.filter((l) => l.stage === "Policy Issued").length;
  const stale_lead_list = enrichedLeads
    .filter((l) => l.is_stale)
    .sort((a, b) => (b.days_inactive ?? 0) - (a.days_inactive ?? 0));

  const closed_total = total_issued_all_time + lost_leads;
  const conversion_rate =
    closed_total > 0 ? Math.round((total_issued_all_time / closed_total) * 100) : 0;

  const pending_meetings = meetings.filter((m) => m.status === "pending").length;

  const stage_breakdown = LEAD_STAGES.map((stage) => {
    const group = enrichedLeads.filter((l) => l.stage === stage);
    const value = group.reduce(
      (s, l) =>
        s + Number(stage === "Policy Issued" ? l.issued_premium : l.estimated_premium),
      0
    );
    return { stage, count: group.length, value };
  });

  const recentMonths = getRecentMonthKeys(6, now);
  const monthly_trend = recentMonths.map((m) => {
    const summary = computeTargetVsActual(enrichedLeads, targets, actor, m);
    return {
      month: m,
      label: formatShortMonth(m),
      target: summary.target_premium,
      actual: summary.actual_issued_premium,
    };
  });

  const teamRows: TeamPerformanceRow[] = teams.map((team) => {
    const teamLeads = enrichedLeads.filter((l) => l.team_id === team.id);
    const doProfile = profiles.find((p) => p.team_id === team.id && p.role === "do");
    const activeAgents = profiles.filter(
      (p) => p.team_id === team.id && p.role === "agent" && p.is_active
    ).length;
    const teamIssued = teamLeads.filter(
      (l) => l.stage === "Policy Issued" && monthFromIso(l.last_activity_at) === month
    );
    const actual_issued_premium = teamIssued.reduce(
      (s, l) => s + Number(l.issued_premium || 0),
      0
    );
    const teamTarget = targets.find(
      (t) => t.team_id === team.id && t.agent_id === null && t.month === month
    );
    const target_premium = Number(teamTarget?.target_premium ?? 0);
    const target_policies = Number(teamTarget?.target_policies ?? 0);
    return {
      team_id: team.id,
      team_name: team.name,
      region: team.region,
      do_name: doProfile?.full_name ?? "Unassigned",
      active_agents: activeAgents,
      total_leads: teamLeads.length,
      stale_leads: teamLeads.filter((l) => l.is_stale).length,
      issued_policies: teamIssued.length,
      target_policies,
      policy_achievement_pct: computeAchievementPct(teamIssued.length, target_policies),
      target_premium,
      actual_issued_premium,
      achievement_pct: computeAchievementPct(actual_issued_premium, target_premium),
    };
  });

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const agentRows: AgentPerformanceRow[] = profiles
    .filter((p) => p.role === "agent")
    .map((agent) => {
      const aLeads = enrichedLeads.filter((l) => l.assigned_agent_id === agent.id);
      const aIssuedMonth = aLeads.filter(
        (l) => l.stage === "Policy Issued" && monthFromIso(l.last_activity_at) === month
      );
      const actual_issued_premium = aIssuedMonth.reduce(
        (s, l) => s + Number(l.issued_premium || 0),
        0
      );
      const aTarget = targets.find(
        (t) => t.agent_id === agent.id && t.month === month
      );
      const target_premium = Number(aTarget?.target_premium ?? 0);
      const target_policies = Number(aTarget?.target_policies ?? 0);
      return {
        agent_id: agent.id,
        full_name: agent.full_name,
        email: agent.email,
        phone: agent.phone,
        team_id: agent.team_id ?? "",
        team_name: teamMap.get(agent.team_id ?? "")?.name ?? "Unknown Division",
        is_active: agent.is_active,
        total_leads: aLeads.length,
        open_leads: aLeads.filter(
          (l) => l.stage !== "Policy Issued" && l.stage !== "Lost"
        ).length,
        stale_leads: aLeads.filter((l) => l.is_stale).length,
        issued_policies: aIssuedMonth.length,
        target_policies,
        policy_achievement_pct: computeAchievementPct(aIssuedMonth.length, target_policies),
        target_premium,
        actual_issued_premium,
        achievement_pct: computeAchievementPct(actual_issued_premium, target_premium),
      };
    });

  const recent_leads = [...enrichedLeads]
    .sort(
      (a, b) =>
        new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime()
    )
    .slice(0, 6);

  return {
    role: actor.role,
    month,
    mode,
    target,
    total_leads: enrichedLeads.length,
    open_leads,
    stale_leads: stale_lead_list.length,
    lost_leads,
    pending_meetings,
    conversion_rate,
    stage_breakdown,
    monthly_trend,
    teams: teamRows,
    agents: agentRows,
    recent_leads,
    stale_lead_list: stale_lead_list.slice(0, 6),
  };
}
