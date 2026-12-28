import { requireSession } from "@/lib/auth";
import { repoListLeads, repoListProfiles, repoListTeams } from "@/lib/repository";
import { LeadsClient } from "@/components/LeadsClient";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ stale?: string }>;
}) {
  const session = await requireSession();
  const sp = await searchParams;
  const [leads, teams, profiles] = await Promise.all([
    repoListLeads(session.user),
    repoListTeams(session.user),
    repoListProfiles(session.user),
  ]);

  return (
    <LeadsClient
      initialLeads={leads}
      role={session.user.role}
      currentUserId={session.user.id}
      teams={teams}
      profiles={profiles}
      initialStaleOnly={sp.stale === "true"}
    />
  );
}
