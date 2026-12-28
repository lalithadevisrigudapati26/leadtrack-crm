import { NextRequest, NextResponse } from "next/server";
import { getDataMode } from "@/lib/env";
import { toErrorResponse } from "@/lib/errors";
import { DEMO_COOKIE_NAME, signDemoToken } from "@/lib/demo-session";
import { verifyDemoCredentials } from "@/lib/demo-store";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    if (getDataMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.email,
        password: parsed.password,
      });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message ?? "Invalid email or password" },
          { status: 401 }
        );
      }

      const { data: profile, error: profErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .single();

      if (profErr || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Your account is inactive or missing a CRM profile." },
          { status: 403 }
        );
      }

      return NextResponse.json({ user: profile, mode: "supabase" });
    }

    // Local Demo Mode (clearly disclosed in UI)
    const profile = verifyDemoCredentials(parsed.email, parsed.password);
    const token = signDemoToken(profile.id);
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";
    const res = NextResponse.json({ user: profile, mode: "demo" });
    res.cookies.set(DEMO_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
