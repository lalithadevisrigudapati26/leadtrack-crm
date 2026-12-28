import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { repoListTeams } from "@/lib/repository";

export async function GET() {
  try {
    const session = await requireSession();
    const teams = await repoListTeams(session.user);
    return NextResponse.json({ teams });
  } catch (err) {
    return toErrorResponse(err);
  }
}
