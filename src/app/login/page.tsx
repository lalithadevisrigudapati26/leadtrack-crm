import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDataMode } from "@/lib/env";
import { DEMO_ACCOUNTS } from "@/lib/demo-seed";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }
  const mode = getDataMode();
  const demoAccounts = mode === "demo" ? DEMO_ACCOUNTS : [];
  return <LoginClient mode={mode} demoAccounts={demoAccounts} />;
}
