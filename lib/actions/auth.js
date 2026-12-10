"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth/roles";

const loginSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

export async function signIn(_prevState, formData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message, email: formData.get("email") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const messages = {
      invalid_credentials: "Wrong email or password",
      email_not_confirmed: "This email isn't confirmed yet. Ask your admin to confirm it.",
      user_banned: "This account is blocked. Ask your admin.",
      over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
    };
    console.error("Sign-in failed:", error.code, error.message);
    return {
      error: messages[error.code] ?? `Sign-in failed: ${error.message}`,
      email: parsed.data.email,
    };
  }

  // Go straight to this role's home page (the token was just issued by Supabase).
  redirect(homeFor(roleFromToken(data.session?.access_token)));
}

function roleFromToken(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return payload.user_role || null;
  } catch {
    return null;
  }
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
