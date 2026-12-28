import { NextRequest, NextResponse } from "next/server";
import { requireRole, requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoCreateAgent, repoListProfiles, repoListTeams } from "@/lib/repository";
import { createAgentSchema } from "@/lib/validation";

export async function GET() {
  try {
    const session = await requireSession();
    const [profiles, teams] = await Promise.all([
      repoListProfiles(session.user),
      repoListTeams(session.user),
    ]);
    return NextResponse.json({ profiles, teams });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["master_admin", "do"]);
    const body = await req.json();
    const parsed = createAgentSchema.parse(body);
    const agent = await repoCreateAgent(session.user, parsed);
    return NextResponse.json({ agent }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
