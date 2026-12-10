import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client with the SECRET key. Bypasses RLS.
 * Use ONLY for Auth admin tasks (creating logins, setting passwords, blocking).
 * Never for normal data reads/writes: those must go through
 * lib/supabase/server.js so RLS applies and the activity log records the user.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set in .env.local");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
