import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, homeFor } from "@/lib/auth/roles";

/**
 * The logged-in user, or null. Cached per request.
 * Role comes from the verified JWT claim `user_role`, set by the
 * database hook public.custom_access_token_hook. Inactive users have no role.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;

  const claims = data.claims;

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, email, active")
    .eq("id", claims.sub)
    .maybeSingle();

  // A deactivated user loses access immediately in the app, even though
  // their current login token stays valid until it expires (max 1 hour).
  const role = profile?.active === false ? null : claims.user_role || null;

  return {
    id: claims.sub,
    email: claims.email,
    name: profile?.name || claims.email,
    role,
  };
});

/** Use at the top of every page and server action. */
export async function requirePerm(permission) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.role) redirect("/no-access");
  if (!can(user.role, permission)) redirect(homeFor(user.role));
  return user;
}
