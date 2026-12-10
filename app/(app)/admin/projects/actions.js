"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth/session";
import { fieldErrors, formObject, optionalPhone, optionalText } from "@/lib/validation/common";
import { todayIST } from "@/lib/dates";

const LIST = "/admin/projects";
const detail = (id) => `/admin/projects/${id}`;

const optionalId = z.uuid().optional().or(z.literal("").transform(() => undefined));
const optionalRef = z.uuid().nullable().or(z.literal("").transform(() => null));

/** Shorten DB-raised messages ("ERROR: P0001: msg" → "msg"). */
const clean = (m) => m.replace(/^.*?:\s(?=[A-Z])/, "");

// ── Project ──────────────────────────────────────────────────────

const projectSchema = z.object({
  id: optionalId,
  name: z.string().trim().min(2, "Enter the project name").max(120),
  builder_name: optionalText(120),
  office_id: optionalRef,
  address: optionalText(500),
});

export async function saveProject(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = projectSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, ...values } = parsed.data;

  const supabase = await createClient();

  let dup = supabase.from("projects").select("id").ilike("name", values.name.replace(/[%_\\]/g, "\\$&")).limit(1);
  if (id) dup = dup.neq("id", id);
  if ((await dup).data?.length) return { fieldErrors: { name: "A project with this name already exists" } };

  const res = id
    ? await supabase.from("projects").update(values).eq("id", id).select("id").single()
    : await supabase.from("projects").insert({ ...values, active: true }).select("id").single();
  if (res.error) return { error: clean(res.error.message) };

  revalidatePath(LIST);
  revalidatePath(detail(res.data.id));
  return { ok: true, id: res.data.id, created: !id, message: id ? "Project details saved" : `Added ${values.name}` };
}

export async function setProjectActive(id, active) {
  await requirePerm("admin.access");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid project" };
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({ active: Boolean(active) }).eq("id", id);
  if (error) return { error: clean(error.message) };
  revalidatePath(LIST);
  revalidatePath(detail(id));
  return { ok: true };
}

// ── Builder contacts ─────────────────────────────────────────────

const contactSchema = z
  .object({
    id: optionalId,
    project_id: z.uuid(),
    name: z.string().trim().min(2, "Enter the contact's name").max(80),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
      .transform((v) => v || null),
    whatsapp: optionalPhone,
    is_primary: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  })
  .refine((c) => c.email || c.whatsapp, { message: "Add an email or a WhatsApp number", path: ["email"] });

export async function saveContact(_prev, formData) {
  await requirePerm("admin.access");
  const raw = formObject(formData);
  const parsed = contactSchema.safeParse({ ...raw, is_primary: raw.is_primary ?? "false" });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, project_id, ...values } = parsed.data;

  const supabase = await createClient();

  // Only one main contact: clear the old one first.
  if (values.is_primary) {
    let q = supabase.from("project_contacts").update({ is_primary: false }).eq("project_id", project_id).eq("is_primary", true);
    if (id) q = q.neq("id", id);
    const { error } = await q;
    if (error) return { error: clean(error.message) };
  }

  const { error } = id
    ? await supabase.from("project_contacts").update(values).eq("id", id).eq("project_id", project_id)
    : await supabase.from("project_contacts").insert({ ...values, project_id });
  if (error) return { error: clean(error.message) };

  revalidatePath(detail(project_id));
  revalidatePath(LIST);
  return { ok: true, message: `${id ? "Saved" : "Added"} ${values.name}` };
}

export async function removeContact(id, projectId) {
  await requirePerm("admin.access");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid contact" };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from("project_contacts").delete().eq("id", id).select("is_primary, project_id").maybeSingle();
  if (error) return { error: clean(error.message) };

  // If the main contact was removed, make the earliest remaining contact the main one.
  if (removed?.is_primary) {
    const { data: next } = await supabase
      .from("project_contacts")
      .select("id")
      .eq("project_id", removed.project_id)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (next) await supabase.from("project_contacts").update({ is_primary: true }).eq("id", next.id);
  }

  revalidatePath(detail(projectId));
  revalidatePath(LIST);
  return { ok: true };
}

// ── Agreement rates ──────────────────────────────────────────────

const rateSchema = z.object({
  project_id: z.uuid(),
  agreement_type_id: z.uuid({ message: "Choose an agreement type" }),
  cost: z
    .string()
    .trim()
    .transform((v) => v.replace(/[,₹\s]/g, ""))
    .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(v), "Enter an amount like 4500 or 4500.50")
    .transform(Number),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date"),
});

export async function addRate(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = rateSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const values = parsed.data;

  if (values.effective_from < todayIST()) {
    return { fieldErrors: { effective_from: "The start date can't be in the past" } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("project_agreement_rates").insert(values);
  if (error) {
    if (error.code === "23505") return { fieldErrors: { effective_from: "This agreement type already has a rate starting that day" } };
    return { error: clean(error.message) };
  }
  revalidatePath(detail(values.project_id));
  return { ok: true, message: "Rate added" };
}

export async function removeRate(id, projectId) {
  await requirePerm("admin.access");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid rate" };
  const supabase = await createClient();
  const { error } = await supabase.from("project_agreement_rates").delete().eq("id", id);
  if (error) return { error: clean(error.message) };
  revalidatePath(detail(projectId));
  return { ok: true };
}
