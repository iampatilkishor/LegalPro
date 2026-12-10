import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the password-reset email link lands.
 *  - ?token_hash=…&type=recovery  (our email template; works on any device)
 *  - ?code=…                      (Supabase's default link; same browser only)
 * On success the user is signed in and sent to `next` (the new-password page).
 */
export async function GET(request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/reset-password";
  // Only same-site paths, never "//other-site.com".
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/reset-password";

  const supabase = await createClient();
  let error = new Error("Missing link details");
  if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  }

  if (error) {
    console.error("Reset link failed:", error.message);
    return NextResponse.redirect(new URL("/login?error=link", url.origin));
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
