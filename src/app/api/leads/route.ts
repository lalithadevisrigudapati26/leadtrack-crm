import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import {
  computeFilteredLeadTotals,
  parseLeadFiltersFromParams,
} from "@/lib/lead-filters";
import { repoCreateLead, repoListLeads } from "@/lib/repository";
import { createLeadSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const filters = parseLeadFiltersFromParams(req.nextUrl.searchParams);
    const leads = await repoListLeads(session.user, filters);
    const totals = computeFilteredLeadTotals(leads);
    return NextResponse.json({ leads, totals });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const parsed = createLeadSchema.parse(body);
    const lead = await repoCreateLead(session.user, parsed);
    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
