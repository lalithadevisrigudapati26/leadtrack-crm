import { NextRequest, NextResponse } from "next/server";
import { requireRole, requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoListTargets, repoUpsertTarget } from "@/lib/repository";
import { upsertTargetSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const month = req.nextUrl.searchParams.get("month") ?? undefined;
    const targets = await repoListTargets(session.user, month);
    return NextResponse.json({ targets });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["master_admin", "do"]);
    const body = await req.json();
    const parsed = upsertTargetSchema.parse(body);
    const target = await repoUpsertTarget(session.user, parsed);
    return NextResponse.json({ target });
  } catch (err) {
    return toErrorResponse(err);
  }
}
