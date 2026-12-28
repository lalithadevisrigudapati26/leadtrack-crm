import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDataMode } from "@/lib/env";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null, team: null, mode: getDataMode() });
  }
  return NextResponse.json(session);
}
