import crypto from "crypto";
import { cookies } from "next/headers";

export const DEMO_COOKIE_NAME = "leadtrack_demo_session";

const globalForSecret = globalThis as unknown as { __leadtrackDemoSecret?: string };

function getSigningSecret(): string {
  const fromEnv = process.env.DEMO_SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (!globalForSecret.__leadtrackDemoSecret) {
    // Stable fallback for local dev/preview only (real deployments use Supabase Auth).
    globalForSecret.__leadtrackDemoSecret = "leadtrack-local-demo-signing-key-2026";
  }
  return globalForSecret.__leadtrackDemoSecret;
}

export function signDemoToken(userId: string): string {
  const payload = `${userId}.${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDemoToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, ts, sig] = parts;
  if (!userId || !ts || !sig) return null;

  const payload = `${userId}.${ts}`;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
  } catch {
    return null;
  }
  return userId;
}

export async function getDemoSessionUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  return verifyDemoToken(cookieStore.get(DEMO_COOKIE_NAME)?.value);
}
