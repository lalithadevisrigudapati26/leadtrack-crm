import { createClient } from "@supabase/supabase-js";

/**
 * SERVER-ONLY Supabase admin client using the secret service role key.
 * NEVER import this file in client components.
 * Only invoke after explicitly verifying the authenticated caller's role and scope.
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required on the server for user provisioning."
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
