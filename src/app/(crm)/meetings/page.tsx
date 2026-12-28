import { requireSession } from "@/lib/auth";
import { repoListLeads, repoListMeetings } from "@/lib/repository";
import { MeetingsClient } from "@/components/MeetingsClient";

export const dynamic = "force-dynamic";

export default async function MeetingsPage() {
  const session = await requireSession();
  const [meetings, leads] = await Promise.all([
    repoListMeetings(session.user),
    repoListLeads(session.user),
  ]);

  return (
    <MeetingsClient
      initialMeetings={meetings}
      leads={leads}
      role={session.user.role}
    />
  );
}
