export type UserRole = "master_admin" | "do" | "agent";

export const LEAD_STAGES = [
  "New",
  "Contacted",
  "Met",
  "Canvassing",
  "DO Meeting",
  "Proposal Submitted",
  "Policy Issued",
  "Lost",
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

export const ACTIVE_LEAD_STAGES: LeadStage[] = [
  "New",
  "Contacted",
  "Met",
  "Canvassing",
  "DO Meeting",
  "Proposal Submitted",
];

export const POLICY_TYPES = [
  "Term Life",
  "Whole Life",
  "Health Insurance",
  "Endowment Plan",
  "Retirement Annuity",
  "Child Education",
] as const;

export const LEAD_SOURCES = [
  "Referral",
  "Walk-in",
  "Corporate Seminar",
  "Cold Call",
  "Existing Client",
  "Digital Campaign",
] as const;

export type MeetingStatus = "pending" | "approved" | "rescheduled" | "rejected" | "completed";

export const STALE_DAYS_THRESHOLD = 14;

export interface Team {
  id: string;
  name: string;
  region: string;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  team_id: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  team_id: string;
  assigned_agent_id: string;
  full_name: string;
  email: string | null;
  phone: string;
  company: string | null;
  area?: string | null;
  policy_type: string;
  estimated_premium: number;
  issued_premium: number;
  policy_number: string | null;
  stage: LeadStage;
  source: string;
  notes: string | null;
  next_follow_up: string | null;
  last_activity_at: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // Optional enriched fields returned by repository
  agent_name?: string;
  team_name?: string;
  is_stale?: boolean;
  days_inactive?: number;
}

export type HistoryEventType = "stage_change" | "reassignment" | "note";

export interface LeadStageHistory {
  id: string;
  lead_id: string;
  team_id: string;
  event_type?: HistoryEventType;
  from_stage: LeadStage | null;
  to_stage: LeadStage | null;
  changed_by: string | null;
  changed_by_name: string;
  note: string | null;
  created_at: string;
}

export interface MonthlyTarget {
  id: string;
  team_id: string;
  agent_id: string | null;
  month: string; // YYYY-MM
  target_premium: number;
  target_policies: number;
  created_at: string;
  updated_at: string;
}

export interface MeetingRequest {
  id: string;
  lead_id: string;
  team_id: string;
  agent_id: string;
  do_id: string | null;
  requested_for: string;
  location: string | null;
  agenda: string;
  status: MeetingStatus;
  do_notes: string | null;
  created_at: string;
  updated_at: string;
  // Enriched display fields
  lead_name?: string;
  lead_phone?: string;
  lead_policy_type?: string;
  agent_name?: string;
  team_name?: string;
}

export interface TargetVsActualSummary {
  month: string;
  target_premium: number;
  actual_issued_premium: number;
  pipeline_estimated_premium: number;
  target_policies: number;
  issued_policies: number;
  achievement_pct: number;
  policy_achievement_pct: number;
  gap_premium: number;
}

export interface TeamPerformanceRow {
  team_id: string;
  team_name: string;
  region: string;
  do_name: string;
  active_agents: number;
  total_leads: number;
  stale_leads: number;
  issued_policies: number;
  target_policies: number;
  policy_achievement_pct: number;
  target_premium: number;
  actual_issued_premium: number;
  achievement_pct: number;
}

export interface AgentPerformanceRow {
  agent_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  team_id: string;
  team_name: string;
  is_active: boolean;
  total_leads: number;
  open_leads: number;
  stale_leads: number;
  issued_policies: number;
  target_policies: number;
  policy_achievement_pct: number;
  target_premium: number;
  actual_issued_premium: number;
  achievement_pct: number;
}

export interface DashboardSummary {
  role: UserRole;
  month: string;
  mode: "supabase" | "demo";
  target: TargetVsActualSummary;
  total_leads: number;
  open_leads: number;
  stale_leads: number;
  lost_leads: number;
  pending_meetings: number;
  conversion_rate: number;
  stage_breakdown: Array<{ stage: LeadStage; count: number; value: number }>;
  monthly_trend: Array<{
    month: string;
    label: string;
    target: number;
    actual: number;
  }>;
  teams: TeamPerformanceRow[];
  agents: AgentPerformanceRow[];
  recent_leads: Lead[];
  stale_lead_list: Lead[];
}

export interface AppSession {
  user: Profile;
  team: Team | null;
  mode: "supabase" | "demo";
}
