"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserSquare2,
} from "lucide-react";
import { LeadFormModal } from "./LeadFormModal";
import { EmptyState } from "./EmptyState";
import {
  LEAD_SOURCES,
  LEAD_STAGES,
  POLICY_TYPES,
  type Lead,
  type Profile,
  type Team,
  type UserRole,
} from "@/lib/types";
import {
  buildLeadFilterSearchParams,
  computeFilteredLeadTotals,
  matchesLeadFilters,
  type LeadFilters,
} from "@/lib/lead-filters";
import { cn, formatCurrency, formatDate, getStageBadgeClass } from "@/lib/utils";

export function LeadsClient({
  initialLeads,
  role,
  currentUserId,
  teams,
  profiles,
  initialStaleOnly = false,
}: {
  initialLeads: Lead[];
  role: UserRole;
  currentUserId: string;
  teams: Team[];
  profiles: Profile[];
  initialStaleOnly?: boolean;
}) {
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [areaFilter, setAreaFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [staleOnly, setStaleOnly] = useState(initialStaleOnly);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  const activeFilters: LeadFilters = useMemo(
    () => ({
      search: search.trim() || undefined,
      stage: stageFilter !== "all" ? stageFilter : undefined,
      teamId: teamFilter !== "all" ? teamFilter : undefined,
      agentId: agentFilter !== "all" ? agentFilter : undefined,
      product: productFilter !== "all" ? productFilter : undefined,
      source: sourceFilter !== "all" ? sourceFilter : undefined,
      area: areaFilter !== "all" ? areaFilter : undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      staleOnly,
    }),
    [
      search,
      stageFilter,
      teamFilter,
      agentFilter,
      productFilter,
      sourceFilter,
      areaFilter,
      dateFrom,
      dateTo,
      staleOnly,
    ]
  );

  const filteredLeads = useMemo(
    () => leads.filter((l) => matchesLeadFilters(l, activeFilters)),
    [leads, activeFilters]
  );

  const availableAreas = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.area?.trim()) set.add(l.area.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const staleCount = useMemo(() => leads.filter((l) => l.is_stale).length, [leads]);
  const totals = useMemo(() => computeFilteredLeadTotals(filteredLeads), [filteredLeads]);
  const issuedSum = totals.issued_premium_sum;

  function handleSaved(saved: Lead) {
    setLeads((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      if (idx === -1) return [saved, ...prev];
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
    showToast(editingLead ? "Lead updated and history logged." : "New lead created.");
    setEditingLead(null);
  }

  async function handleDelete(lead: Lead) {
    if (!window.confirm(`Delete lead "${lead.full_name}"? This cannot be undone.`)) {
      return;
    }
    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "Failed to delete lead");
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    showToast("Lead removed.");
  }

  function buildExportUrl(): string {
    const sp = buildLeadFilterSearchParams(activeFilters);
    const qs = sp.toString();
    return qs ? `/api/leads/export?${qs}` : "/api/leads/export";
  }

  const agents = profiles.filter((p) => p.role === "agent");
  const hasAnyFilter =
    stageFilter !== "all" ||
    teamFilter !== "all" ||
    agentFilter !== "all" ||
    productFilter !== "all" ||
    sourceFilter !== "all" ||
    areaFilter !== "all" ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    staleOnly ||
    Boolean(search.trim());

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Pipeline Management
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Leads Pipeline
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Showing <span className="font-semibold text-slate-800">{totals.total_count}</span> leads ({totals.open_count} open, {totals.issued_count} issued) · Issued actual in view:{" "}
            <span className="font-semibold text-emerald-700 tabular-nums">
              {formatCurrency(issuedSum)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a href={buildExportUrl()} className="crm-btn-secondary">
            <Download className="h-4 w-4" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => {
              setEditingLead(null);
              setModalOpen(true);
            }}
            className="crm-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Lead
          </button>
        </div>
      </div>

      {toast ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="crm-card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, policy, company, agent..."
              className="crm-input pl-10"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="crm-input"
              aria-label="Filter by stage"
            >
              <option value="all">All Stages</option>
              {LEAD_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {role === "master_admin" ? (
            <div className="md:col-span-2">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="crm-input"
                aria-label="Filter by Development Officer"
              >
                <option value="all">All DOs / Divisions</option>
                {teams.map((t) => {
                  const doName = profiles.find(
                    (p) => p.role === "do" && p.team_id === t.id
                  )?.full_name;
                  return (
                    <option key={t.id} value={t.id}>
                      {doName ? `${doName} (${t.name})` : t.name}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : null}

          {role !== "agent" ? (
            <div className={role === "master_admin" ? "md:col-span-2" : "md:col-span-4"}>
              <select
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="crm-input"
                aria-label="Filter by agent"
              >
                <option value="all">All Agents</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                    {!a.is_active ? " (Inactive)" : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {/* Row 2: Product, Source, Area, Date Range (IST) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="crm-input"
            aria-label="Filter by product"
          >
            <option value="all">All Products</option>
            {POLICY_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="crm-input"
            aria-label="Filter by source"
          >
            <option value="all">All Sources</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="crm-input"
            aria-label="Filter by area"
          >
            <option value="all">All Areas</option>
            {availableAreas.map((ar) => (
              <option key={ar} value={ar}>
                {ar}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="crm-input"
            aria-label="Filter from date (IST)"
            title="From date (IST)"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="crm-input"
            aria-label="Filter to date (IST)"
            title="To date (IST)"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setStaleOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
              staleOnly
                ? "border-amber-400 bg-amber-100 text-amber-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            <AlertCircle className="h-3.5 w-3.5" />
            Stale 14+ days ({staleCount})
          </button>

          {hasAnyFilter ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStageFilter("all");
                setTeamFilter("all");
                setAgentFilter("all");
                setProductFilter("all");
                setSourceFilter("all");
                setAreaFilter("all");
                setDateFrom("");
                setDateTo("");
                setStaleOnly(false);
              }}
              className="text-xs font-semibold text-emerald-700 hover:underline px-2"
            >
              Reset filters
            </button>
          ) : null}
        </div>
      </div>

      {/* Empty State */}
      {filteredLeads.length === 0 ? (
        <EmptyState
          icon={UserSquare2}
          title="No matching leads found"
          description="Try adjusting your search or filter criteria, or add a new prospect to your pipeline."
          action={
            <button
              type="button"
              onClick={() => {
                setEditingLead(null);
                setModalOpen(true);
              }}
              className="crm-btn-primary"
            >
              <Plus className="h-4 w-4" /> Add Lead
            </button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="crm-card hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Lead</th>
                    <th className="px-4 py-3.5">Policy & Source</th>
                    <th className="px-4 py-3.5">Stage</th>
                    <th className="px-4 py-3.5">Owner</th>
                    <th className="px-4 py-3.5 text-right">Est. / Issued</th>
                    <th className="px-4 py-3.5">Last Activity</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      className={cn(
                        "transition hover:bg-emerald-50/35",
                        lead.is_stale && "bg-amber-50/25"
                      )}
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/leads/${lead.id}`}
                          className="font-semibold text-slate-900 hover:text-emerald-700"
                        >
                          {lead.full_name}
                        </Link>
                        <div className="text-xs text-slate-500">{lead.phone}</div>
                        {lead.company ? (
                          <div className="text-[11px] text-slate-400">{lead.company}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800">{lead.policy_type}</div>
                        <div className="text-xs text-slate-500">{lead.source}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            getStageBadgeClass(lead.stage)
                          )}
                        >
                          {lead.stage}
                        </span>
                        {lead.is_stale ? (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                            <AlertCircle className="h-3 w-3" />
                            Stale ({lead.days_inactive}d)
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800 font-medium">{lead.agent_name}</div>
                        {role === "master_admin" ? (
                          <div className="text-[11px] text-slate-500">{lead.team_name}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="text-xs text-slate-500">
                          Est: {formatCurrency(lead.estimated_premium)}
                        </div>
                        {lead.stage === "Policy Issued" ? (
                          <div className="text-xs font-bold text-emerald-700">
                            Issued: {formatCurrency(lead.issued_premium)}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">Issued: ₹0</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <div>{formatDate(lead.last_activity_at)}</div>
                        {lead.next_follow_up ? (
                          <div className="text-[11px] text-emerald-700">
                            Next: {formatDate(lead.next_follow_up)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/leads/${lead.id}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                            title="View Details & Stage History"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLead(lead);
                              setModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Edit Lead"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {role !== "agent" ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(lead)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete Lead"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredLeads.map((lead) => (
              <div
                key={lead.id}
                className={cn(
                  "crm-card p-4 space-y-2.5",
                  lead.is_stale && "border-amber-300 bg-amber-50/25"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/leads/${lead.id}`}
                      className="text-base font-bold text-slate-900"
                    >
                      {lead.full_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {lead.phone} · {lead.policy_type}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                      getStageBadgeClass(lead.stage)
                    )}
                  >
                    {lead.stage}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{lead.agent_name}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {lead.stage === "Policy Issued"
                      ? `Issued ${formatCurrency(lead.issued_premium)}`
                      : `Est. ${formatCurrency(lead.estimated_premium)}`}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] text-slate-500">
                    {lead.is_stale ? (
                      <span className="font-bold text-amber-700">
                        Stale · {lead.days_inactive}d inactive
                      </span>
                    ) : (
                      `Updated ${formatDate(lead.last_activity_at)}`
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLead(lead);
                        setModalOpen(true);
                      }}
                      className="text-xs font-semibold text-slate-700 hover:underline"
                    >
                      Edit
                    </button>
                    <Link
                      href={`/leads/${lead.id}`}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Details →
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <LeadFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={handleSaved}
        lead={editingLead}
        role={role}
        currentUserId={currentUserId}
        teams={teams}
        profiles={profiles}
      />
    </div>
  );
}
