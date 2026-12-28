import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoGetDashboard } from "@/lib/repository";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const month = req.nextUrl.searchParams.get("month") ?? undefined;
    const summary = await repoGetDashboard(session.user, month);
    return NextResponse.json(summary);
  } catch (err) {
    return toErrorResponse(err);
  }
}
