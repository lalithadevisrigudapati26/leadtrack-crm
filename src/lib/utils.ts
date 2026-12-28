import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  STALE_DAYS_THRESHOLD,
  type Lead,
  type LeadStage,
  type MeetingStatus,
  type UserRole,
} from "./types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  if (amount >= 10_000_000) {
    return `₹${(amount / 10_000_000).toFixed(2)}Cr`;
  }
  if (amount >= 100_000) {
    return `₹${(amount / 100_000).toFixed(1)}L`;
  }
  if (amount >= 1_000) {
    return `₹${(amount / 1_000).toFixed(0)}K`;
  }
  return `₹${Math.round(amount)}`;
}

const IST_MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Extract calendar date key (YYYY-MM-DD) in India Standard Time (Asia/Kolkata). */
export function getIstDateKey(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return typeof input === "string" ? input.slice(0, 10) : "";
  }
  const parts = IST_DATE_FORMATTER.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Extract the calendar month key (YYYY-MM) in India Standard Time (Asia/Kolkata, UTC+05:30).
 * Ensures events between 00:00 and 05:29 IST on the 1st of a month count in the right IST month.
 */
export function getIstMonthKey(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return typeof input === "string" ? input.slice(0, 7) : "";
  }
  const parts = IST_MONTH_FORMATTER.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  return getIstMonthKey(date);
}

/**
 * Normalize a phone number for duplicate detection within a DO team.
 * Strips formatting/non-digits, removes leading country code 91 (12-digit Indian number)
 * or trunk prefix 0 (11-digit number) so +91 98101-55101, 09810155101, and 9810155101 match.
 */
export function normalizePhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

/** Calculate rounded achievement percentage safely (never returns NaN or Infinity). */
export function computeAchievementPct(actual: number, target: number): number {
  if (!Number.isFinite(target) || target <= 0) return 0;
  return Math.round((actual / target) * 100);
}

export function formatMonthLabel(monthKey: string): string {
  const parts = monthKey.split("-");
  const year = Number(parts[0] ?? 2026);
  const month = Number(parts[1] ?? 1);
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(
    new Date(year, month - 1, 1)
  );
}

export function formatShortMonth(monthKey: string): string {
  const parts = monthKey.split("-");
  const year = Number(parts[0] ?? 2026);
  const month = Number(parts[1] ?? 1);
  return new Intl.DateTimeFormat("en-US", { month: "short" }).format(
    new Date(year, month - 1, 1)
  );
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function getDaysInactive(lastActivityIso: string, now: Date = new Date()): number {
  const last = new Date(lastActivityIso).getTime();
  if (Number.isNaN(last)) return 0;
  return Math.max(0, Math.floor((now.getTime() - last) / (1000 * 60 * 60 * 24)));
}

export function isLeadStale(lead: Pick<Lead, "stage" | "last_activity_at">, now: Date = new Date()): boolean {
  if (lead.stage === "Policy Issued" || lead.stage === "Lost") return false;
  return getDaysInactive(lead.last_activity_at, now) >= STALE_DAYS_THRESHOLD;
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case "master_admin":
      return "Master Admin";
    case "do":
      return "Development Officer";
    case "agent":
      return "Insurance Agent";
  }
}

export function getRoleBadgeClass(role: UserRole): string {
  switch (role) {
    case "master_admin":
      return "bg-emerald-950 text-emerald-100 border-emerald-800";
    case "do":
      return "bg-emerald-100 text-emerald-900 border-emerald-200";
    case "agent":
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export function getStageBadgeClass(stage: LeadStage): string {
  switch (stage) {
    case "New":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "Contacted":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "Met":
      return "bg-violet-50 text-violet-700 border-violet-200";
    case "Canvassing":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "DO Meeting":
      return "bg-teal-50 text-teal-800 border-teal-200";
    case "Proposal Submitted":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Policy Issued":
      return "bg-emerald-600 text-white border-emerald-700";
    case "Lost":
      return "bg-rose-50 text-rose-700 border-rose-200";
  }
}

export function getMeetingStatusBadgeClass(status: MeetingStatus): string {
  switch (status) {
    case "pending":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "approved":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "rescheduled":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "completed":
      return "bg-slate-900 text-white border-slate-900";
    case "rejected":
      return "bg-rose-50 text-rose-700 border-rose-200";
  }
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Strictly compute actual issued premium: ONLY Policy Issued leads count. */
export function computeIssuedPremium(leads: ReadonlyArray<Pick<Lead, "stage" | "issued_premium">>): number {
  return leads.reduce((sum, l) => {
    if (l.stage !== "Policy Issued") return sum;
    return sum + Number(l.issued_premium || 0);
  }, 0);
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Protect against CSV formula injection in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function getRecentMonthKeys(count = 6, endDate: Date = new Date()): string[] {
  const [yStr, mStr] = getIstMonthKey(endDate).split("-");
  const baseYear = Number(yStr ?? 2026);
  const baseMonthIndex = Number(mStr ?? 1) - 1;
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonthIndex - i, 15));
    result.push(getIstMonthKey(d));
  }
  return result;
}
