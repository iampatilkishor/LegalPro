"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { homeFor } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";

/** This site's address, e.g. http://localhost:3000 or the live domain. */
async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// ── Step 1: "Forgot password?" → email a reset link ─────────────────

export async function requestPasswordReset(_prev, formData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.email().safeParse(email).success) {
    return { error: "Enter a valid email", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/reset-password`,
  });

  if (error) {
    console.error("Password reset email failed:", error.code, error.message);
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: "Too many reset emails. Wait a few minutes and try again.", email };
    }
    // Don't reveal whether the email has an account; other errors are
    // set-up problems (email settings), so say so plainly.
    if (error.code !== "user_not_found") {
      return { error: "Couldn't send the email right now. Ask your admin to reset your password.", email };
    }
  }

  // Same answer whether or not the account exists.
  return { sent: true, email };
}

// ── Step 2: set the new password (logged in via the email link) ──────

const newPasswordSchema = z
  .object({
    password: z.string().min(8, "At least 8 characters").max(72, "At most 72 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

export async function setNewPassword(_prev, formData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=link");

  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    const fieldErrors = {};
    for (const i of parsed.error.issues) fieldErrors[i.path[0]] ??= i.message;
    return { fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const messages = {
      same_password: "That's your current password. Choose a different one.",
      weak_password: "That password is too weak. Use a longer one with letters and numbers.",
      reauthentication_needed: "For security, sign out and use “Forgot password?” to set a new one.",
    };
    console.error("Password change failed:", error.code, error.message);
    return { error: messages[error.code] ?? `Couldn't change the password: ${error.message}` };
  }

  // Passwords live in Supabase Auth, which table triggers don't see. Log it here.
  const { error: logError } = await supabase.rpc("log_own_password_reset");
  if (logError) console.error("Activity log failed for password change:", logError.message);

  return { done: true, home: homeFor(user.role) };
}
