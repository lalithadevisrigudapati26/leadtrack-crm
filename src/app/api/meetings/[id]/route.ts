import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoUpdateMeetingStatus } from "@/lib/repository";
import { updateMeetingStatusSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["master_admin", "do"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateMeetingStatusSchema.parse(body);
    const meeting = await repoUpdateMeetingStatus(
      session.user,
      id,
      parsed.status,
      parsed.do_notes,
      parsed.requested_for || undefined
    );
    return NextResponse.json({ meeting });
  } catch (err) {
    return toErrorResponse(err);
  }
}
