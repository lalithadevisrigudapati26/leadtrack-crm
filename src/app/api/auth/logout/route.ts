import { NextResponse } from "next/server";
import { getDataMode } from "@/lib/env";
import { DEMO_COOKIE_NAME } from "@/lib/demo-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (getDataMode() === "supabase") {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore signout errors when clearing session
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
