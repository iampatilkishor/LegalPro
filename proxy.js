import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { can, homeFor, permForPath } from "@/lib/auth/roles";

// Only for signed-out users (signed-in users are sent to their home page).
const PUBLIC_PATHS = ["/login", "/forgot-password"];
// Open to everyone: the password-reset email link lands here.
const ALWAYS_OPEN = ["/auth/confirm"];

/**
 * Runs before every page:
 * 1. refreshes the Supabase session cookie,
 * 2. sends logged-out users to /login,
 * 3. sends users away from sections their role can't open.
 * Pages still check permissions themselves; this is the first gate, not the only one.
 */
export async function proxy(request) {
  let response = NextResponse.next({ request });

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY;

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Verifies the JWT and refreshes it if needed. Do not remove.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const role = claims?.user_role || null;
  const { pathname } = request.nextUrl;

  const redirectTo = (path) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    const res = NextResponse.redirect(url);
    // keep any refreshed session cookies
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (ALWAYS_OPEN.includes(pathname)) return response;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (!claims) {
    return isPublic ? response : redirectTo("/login");
  }

  // Logged in
  if (isPublic || pathname === "/") return redirectTo(homeFor(role));
  if (!role) return pathname === "/no-access" ? response : redirectTo("/no-access");

  const perm = permForPath(pathname);
  if (perm && !can(role, perm)) return redirectTo(homeFor(role));

  return response;
}

export const config = {
  matcher: [
    // everything except Next internals, static files and API routes
    "/((?!_next/static|_next/image|api/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
