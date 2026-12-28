import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import {
  repoDeleteLead,
  repoGetLeadDetail,
  repoUpdateLead,
} from "@/lib/repository";
import { updateLeadSchema } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const detail = await repoGetLeadDetail(session.user, id);
    return NextResponse.json(detail);
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateLeadSchema.parse(body);
    const lead = await repoUpdateLead(session.user, id, parsed);
    return NextResponse.json({ lead });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    await repoDeleteLead(session.user, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
