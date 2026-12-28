"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummary } from "@/lib/types";
import { formatCompactCurrency, formatCurrency } from "@/lib/utils";

const STAGE_COLORS: Record<string, string> = {
  New: "#38bdf8",
  Contacted: "#6366f1",
  Met: "#8b5cf6",
  Canvassing: "#f59e0b",
  "DO Meeting": "#14b8a6",
  "Proposal Submitted": "#10b981",
  "Policy Issued": "#047857",
  Lost: "#f43f5e",
};

export function DashboardCharts({ summary }: { summary: DashboardSummary }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Monthly Target vs Actual Issued Premium */}
      <div className="crm-card p-5 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Target vs Actual Issued Premium
            </h3>
            <p className="text-xs text-slate-500">
              Last 6 months · Actual counts only <span className="font-semibold text-emerald-700">Policy Issued</span> leads
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200" />
              Target
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
              Issued Actual
            </span>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary.monthly_trend}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#64748b", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactCurrency(Number(v))}
                tick={{ fill: "#64748b", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                cursor={{ fill: "#ecfdf5", opacity: 0.6 }}
                formatter={(value, name) => [
                  formatCurrency(Number(value)),
                  name === "target" ? "Monthly Target" : "Issued Actual",
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #d1fae5",
                  boxShadow: "0 8px 24px -8px rgba(2,44,34,0.18)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="target" fill="#a7f3d0" radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="actual" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Pipeline Stage Breakdown */}
      <div className="crm-card p-5 xl:col-span-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">Lead Stage Distribution</h3>
          <p className="text-xs text-slate-500">
            Count of leads across all 8 pipeline stages
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary.stage_breakdown}
              layout="vertical"
              margin={{ top: 0, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fill: "#64748b", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="stage"
                width={118}
                tick={{ fill: "#334155", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#f8fafc" }}
                formatter={(value) => [`${value} leads`, "Count"]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16}>
                {summary.stage_breakdown.map((entry) => (
                  <Cell
                    key={entry.stage}
                    fill={STAGE_COLORS[entry.stage] ?? "#059669"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
