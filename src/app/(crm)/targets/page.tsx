import { requireSession } from "@/lib/auth";
import {
  repoGetDashboard,
  repoListProfiles,
  repoListTeams,
} from "@/lib/repository";
import { TargetsClient } from "@/components/TargetsClient";

export const dynamic = "force-dynamic";

export default async function TargetsPage() {
  const session = await requireSession();
  const [summary, teams, profiles] = await Promise.all([
    repoGetDashboard(session.user),
    repoListTeams(session.user),
    repoListProfiles(session.user),
  ]);

  return (
    <TargetsClient
      initialSummary={summary}
      role={session.user.role}
      teams={teams}
      profiles={profiles}
    />
  );
}
