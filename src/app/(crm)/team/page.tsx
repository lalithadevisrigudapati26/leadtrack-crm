import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { repoGetDashboard, repoListTeams } from "@/lib/repository";
import { TeamClient } from "@/components/TeamClient";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const session = await requireSession();
  if (session.user.role === "agent") {
    return (
      <div className="crm-card p-8 max-w-lg mx-auto text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Restricted Area</h1>
        <p className="text-sm text-slate-600">
          Team and agent management is restricted to Development Officers and Master Admins.
        </p>
        <Link href="/dashboard" className="crm-btn-primary inline-flex">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const [summary, teams] = await Promise.all([
    repoGetDashboard(session.user),
    repoListTeams(session.user),
  ]);

  return (
    <TeamClient
      initialAgents={summary.agents}
      teams={teams}
      role={session.user.role}
    />
  );
}
