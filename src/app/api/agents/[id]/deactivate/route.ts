import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoDeactivateAndReassignAgent } from "@/lib/repository";
import { deactivateAgentSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["master_admin", "do"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = deactivateAgentSchema.parse(body);
    const result = await repoDeactivateAndReassignAgent(
      session.user,
      id,
      parsed.reassign_to_agent_id,
      parsed.include_closed
    );
    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
