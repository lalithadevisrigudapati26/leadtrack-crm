import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoCreateMeeting, repoListMeetings } from "@/lib/repository";
import { createMeetingSchema } from "@/lib/validation";

export async function GET() {
  try {
    const session = await requireSession();
    const meetings = await repoListMeetings(session.user);
    return NextResponse.json({ meetings });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = await req.json();
    const parsed = createMeetingSchema.parse(body);
    const meeting = await repoCreateMeeting(session.user, parsed);
    return NextResponse.json({ meeting }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
