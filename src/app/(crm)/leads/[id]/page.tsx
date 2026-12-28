import { notFound } from "next/navigation";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import {
  repoGetLeadDetail,
  repoListProfiles,
  repoListTeams,
} from "@/lib/repository";
import { LeadDetailClient } from "@/components/LeadDetailClient";

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  try {
    const [detail, teams, profiles] = await Promise.all([
      repoGetLeadDetail(session.user, id),
      repoListTeams(session.user),
      repoListProfiles(session.user),
    ]);

    return (
      <LeadDetailClient
        initialLead={detail.lead}
        initialHistory={detail.history}
        initialMeetings={detail.meetings}
        role={session.user.role}
        currentUserId={session.user.id}
        teams={teams}
        profiles={profiles}
      />
    );
  } catch (err) {
    if (err instanceof AppError && err.status === 403) {
      return (
        <div className="crm-card p-8 max-w-lg mx-auto text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Access Denied</h1>
          <p className="text-sm text-slate-600">{err.message}</p>
          <Link href="/leads" className="crm-btn-primary inline-flex">
            Back to Leads
          </Link>
        </div>
      );
    }
    notFound();
  }
}
