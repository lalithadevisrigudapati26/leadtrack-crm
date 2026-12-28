import { isLeadStale, getIstDateKey } from "./utils";
import type { Lead } from "./types";

export interface LeadFilters {
  search?: string;
  stage?: string;
  teamId?: string;
  agentId?: string;
  product?: string;
  source?: string;
  area?: string;
  dateFrom?: string; // YYYY-MM-DD (IST)
  dateTo?: string; // YYYY-MM-DD (IST)
  staleOnly?: boolean;
}

export function parseLeadFiltersFromParams(sp: URLSearchParams): LeadFilters {
  const clean = (key: string): string | undefined => {
    const v = sp.get(key)?.trim();
    return v && v !== "all" ? v : undefined;
  };
  return {
    search: clean("search"),
    stage: clean("stage"),
    teamId: clean("teamId") ?? clean("doId"),
    agentId: clean("agentId"),
    product: clean("product"),
    source: clean("source"),
    area: clean("area"),
    dateFrom: clean("dateFrom"),
    dateTo: clean("dateTo"),
    staleOnly: sp.get("stale") === "true",
  };
}

export function buildLeadFilterSearchParams(filters: LeadFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (filters.search?.trim()) sp.set("search", filters.search.trim());
  if (filters.stage && filters.stage !== "all") sp.set("stage", filters.stage);
  if (filters.teamId && filters.teamId !== "all") sp.set("teamId", filters.teamId);
  if (filters.agentId && filters.agentId !== "all") sp.set("agentId", filters.agentId);
  if (filters.product && filters.product !== "all") sp.set("product", filters.product);
  if (filters.source && filters.source !== "all") sp.set("source", filters.source);
  if (filters.area && filters.area !== "all") sp.set("area", filters.area);
  if (filters.dateFrom?.trim()) sp.set("dateFrom", filters.dateFrom.trim());
  if (filters.dateTo?.trim()) sp.set("dateTo", filters.dateTo.trim());
  if (filters.staleOnly) sp.set("stale", "true");
  return sp;
}

export function matchesLeadFilters(lead: Lead, filters: LeadFilters): boolean {
  if (filters.teamId && filters.teamId !== "all" && lead.team_id !== filters.teamId) {
    return false;
  }
  if (
    filters.agentId &&
    filters.agentId !== "all" &&
    lead.assigned_agent_id !== filters.agentId
  ) {
    return false;
  }
  if (filters.stage && filters.stage !== "all" && lead.stage !== filters.stage) {
    return false;
  }
  if (
    filters.product &&
    filters.product !== "all" &&
    lead.policy_type.toLowerCase() !== filters.product.trim().toLowerCase()
  ) {
    return false;
  }
  if (
    filters.source &&
    filters.source !== "all" &&
    lead.source.toLowerCase() !== filters.source.trim().toLowerCase()
  ) {
    return false;
  }
  if (filters.area && filters.area !== "all") {
    const leadArea = (lead.area ?? "").trim().toLowerCase();
    if (!leadArea || leadArea !== filters.area.trim().toLowerCase()) {
      return false;
    }
  }
  if (filters.dateFrom || filters.dateTo) {
    const istDate = getIstDateKey(lead.last_activity_at);
    if (filters.dateFrom && istDate < filters.dateFrom) return false;
    if (filters.dateTo && istDate > filters.dateTo) return false;
  }
  if (filters.staleOnly && !isLeadStale(lead)) {
    return false;
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    const hit =
      lead.full_name.toLowerCase().includes(q) ||
      lead.phone.toLowerCase().includes(q) ||
      (lead.email?.toLowerCase().includes(q) ?? false) ||
      (lead.company?.toLowerCase().includes(q) ?? false) ||
      (lead.area?.toLowerCase().includes(q) ?? false) ||
      lead.policy_type.toLowerCase().includes(q) ||
      lead.source.toLowerCase().includes(q) ||
      (lead.policy_number?.toLowerCase().includes(q) ?? false) ||
      (lead.agent_name?.toLowerCase().includes(q) ?? false);
    if (!hit) return false;
  }
  return true;
}

export interface FilteredLeadTotals {
  total_count: number;
  open_count: number;
  issued_count: number;
  stale_count: number;
  estimated_premium_sum: number;
  issued_premium_sum: number;
}

export function computeFilteredLeadTotals(leads: ReadonlyArray<Lead>): FilteredLeadTotals {
  let open_count = 0;
  let issued_count = 0;
  let stale_count = 0;
  let estimated_premium_sum = 0;
  let issued_premium_sum = 0;

  for (const l of leads) {
    estimated_premium_sum += Number(l.estimated_premium || 0);
    if (l.stage === "Policy Issued") {
      issued_count += 1;
      issued_premium_sum += Number(l.issued_premium || 0);
    } else if (l.stage !== "Lost") {
      open_count += 1;
    }
    if (isLeadStale(l)) {
      stale_count += 1;
    }
  }

  return {
    total_count: leads.length,
    open_count,
    issued_count,
    stale_count,
    estimated_premium_sum,
    issued_premium_sum,
  };
}
