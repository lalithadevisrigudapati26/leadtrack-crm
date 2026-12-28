import { getDataMode } from "./env";
import { AppError } from "./errors";
import { getDemoSessionUserId } from "./demo-session";
import { getDemoProfileById, getDemoTeamById } from "./demo-store";
import { createSupabaseServerClient } from "./supabase/server";
import type { AppSession, Profile, Team, UserRole } from "./types";

export async function getSession(): Promise<AppSession | null> {
  const mode = getDataMode();

  if (mode === "supabase") {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) return null;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .eq("is_active", true)
        .single();

      if (profileError || !profile) return null;

      let team: Team | null = null;
      if (profile.team_id) {
        const { data: teamData } = await supabase
          .from("teams")
          .select("*")
          .eq("id", profile.team_id)
          .single();
        team = (teamData as Team | null) ?? null;
      }

      return {
        user: profile as Profile,
        team,
        mode: "supabase",
      };
    } catch {
      return null;
    }
  }

  const userId = await getDemoSessionUserId();
  if (!userId) return null;
  const user = getDemoProfileById(userId);
  if (!user) return null;
  const team = getDemoTeamById(user.team_id);
  return { user, team, mode: "demo" };
}

export async function requireSession(): Promise<AppSession> {
  const session = await getSession();
  if (!session) {
    throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
  }
  return session;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AppSession> {
  const session = await requireSession();
  if (!allowedRoles.includes(session.user.role)) {
    throw new AppError(
      "Forbidden: insufficient permissions for this action",
      403,
      "FORBIDDEN"
    );
  }
  return session;
}
