"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePerm } from "@/lib/auth/session";
import { ROLES } from "@/lib/auth/roles";

const BAN_FOREVER = "876000h"; // 100 years
const PATH = "/admin/users";

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || /^\+?\d{10,13}$/.test(v), "Enter a valid phone number")
  .transform((v) => v || null);

const password = z
  .string()
  .min(8, "At least 8 characters")
  .max(72, "At most 72 characters");

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  phone,
  role: z.enum(ROLES, { message: "Choose a role" }),
  password,
});

const updateSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2, "Enter the full name").max(80),
  phone,
  role: z.enum(ROLES, { message: "Choose a role" }),
});

function fieldErrors(error) {
  const out = {};
  for (const issue of error.issues) out[issue.path[0]] ??= issue.message;
  return out;
}

const form = (fd) => Object.fromEntries(fd.entries());

/** Create a login (Supabase Auth) and the staff profile with a role. */
export async function createUser(_prev, formData) {
  const admin = await requirePerm("admin.access");
  const parsed = createSchema.safeParse(form(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { name, email, phone, role, password } = parsed.data;

  const authAdmin = createAdminClient();
  const { data: created, error: authError } = await authAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // admin-created accounts can sign in straight away
    user_metadata: { name },
  });
  if (authError) {
    if (authError.code === "email_exists" || /already been registered/i.test(authError.message)) {
      return { fieldErrors: { email: "A login with this email already exists" } };
    }
    return { error: `Could not create the login: ${authError.message}` };
  }

  // Profile is written as the signed-in admin, so RLS checks it and the
  // activity log records who added this user.
  const supabase = await createClient();
  const { error: profileError } = await supabase
    .from("profiles")
    .insert({ id: created.user.id, name, email, phone, role, active: true });

  if (profileError) {
    // Undo the login so we don't leave a user without a profile.
    await authAdmin.auth.admin.deleteUser(created.user.id);
    return { error: `Could not save the profile: ${profileError.message}` };
  }

  revalidatePath(PATH);
  return { ok: true, message: `${name} can now sign in as ${email}` };
}

/** Change name, phone or role. */
export async function updateUser(_prev, formData) {
  const admin = await requirePerm("admin.access");
  const parsed = updateSchema.safeParse(form(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, name, phone, role } = parsed.data;

  if (id === admin.id && role !== "admin") {
    return { fieldErrors: { role: "You can't remove your own admin role" } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ name, phone, role }).eq("id", id);
  if (error) return { error: error.message };

  revalidatePath(PATH);
  return {
    ok: true,
    message:
      "Saved. A role change takes effect the next time they sign in (or within an hour).",
  };
}

/** Activate / deactivate. Deactivated users are also blocked from signing in. */
export async function setUserActive(id, active) {
  const admin = await requirePerm("admin.access");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid user" };
  if (id === admin.id && !active) return { error: "You can't deactivate your own account" };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ active }).eq("id", id);
  if (error) return { error: error.message };

  const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : BAN_FOREVER,
  });
  if (banError) {
    return { error: `Profile updated, but blocking the login failed: ${banError.message}` };
  }

  revalidatePath(PATH);
  return { ok: true };
}

/** Admin sets a new password for a staff member. */
export async function resetPassword(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = z.object({ id: z.uuid(), password }).safeParse(form(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const { error } = await createAdminClient().auth.admin.updateUserById(parsed.data.id, {
    password: parsed.data.password,
  });
  if (error) return { error: error.message };

  // Passwords live in Supabase Auth, which table triggers don't see. Log it here.
  const supabase = await createClient();
  const { error: logError } = await supabase.rpc("log_auth_event", {
    p_action: "PASSWORD_RESET",
    p_user_id: parsed.data.id,
  });
  if (logError) console.error("Activity log failed for password reset:", logError.message);

  return { ok: true, message: "Password changed. Share it with them privately." };
}
