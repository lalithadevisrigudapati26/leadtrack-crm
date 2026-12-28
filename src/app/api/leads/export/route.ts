import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { parseLeadFiltersFromParams } from "@/lib/lead-filters";
import { repoListLeads } from "@/lib/repository";
import { escapeCsvCell } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const filters = parseLeadFiltersFromParams(req.nextUrl.searchParams);
    const leads = await repoListLeads(session.user, filters);

    const headers = [
      "Lead Name",
      "Phone",
      "Email",
      "Company",
      "Area",
      "Division (DO Team)",
      "Assigned Agent",
      "Policy Type",
      "Stage",
      "Estimated Premium (INR)",
      "Issued Premium (INR)",
      "Policy Number",
      "Source",
      "Stale (14+ days)",
      "Days Inactive",
      "Next Follow-up",
      "Last Activity",
    ];

    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const l of leads) {
      lines.push(
        [
          l.full_name,
          l.phone,
          l.email ?? "",
          l.company ?? "",
          l.area ?? "",
          l.team_name ?? "",
          l.agent_name ?? "",
          l.policy_type,
          l.stage,
          l.estimated_premium,
          l.stage === "Policy Issued" ? l.issued_premium : 0,
          l.policy_number ?? "",
          l.source,
          l.is_stale ? "Yes" : "No",
          l.days_inactive ?? 0,
          l.next_follow_up ?? "",
          l.last_activity_at,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    const csv = "\uFEFF" + lines.join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leadtrack-leads-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
