import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDataMode } from "@/lib/env";
import { AppError, toErrorResponse } from "@/lib/errors";
import { resetDemoDatabase } from "@/lib/demo-store";

export async function POST() {
  try {
    if (getDataMode() !== "demo") {
      throw new AppError("Reset is only available in Local Demo Mode", 403);
    }
    await requireRole(["master_admin"]);
    resetDemoDatabase();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
