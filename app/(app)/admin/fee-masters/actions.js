"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth/session";
import { fieldErrors, formObject } from "@/lib/validation/common";

const PATH = "/admin/fee-masters";

const idField = z.uuid().optional().or(z.literal("").transform(() => undefined));
const nameField = (label) => z.string().trim().min(2, `Enter the ${label}`).max(80, "At most 80 characters");

/** Money in ₹: accepts "1,500" or "1500.50"; "" → fallback. */
const money = (fallback) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,₹\s]/g, ""))
    .refine((v) => v === "" || /^\d{1,10}(\.\d{1,2})?$/.test(v), "Enter an amount like 1500 or 1500.50")
    .transform((v) => (v === "" ? fallback : Number(v)));

/** Case-insensitive duplicate check, so "sro" and "SRO" can't both exist. */
async function isDuplicate(supabase, table, column, value, id) {
  let q = supabase.from(table).select("id").ilike(column, value.replace(/[%_\\]/g, "\\$&")).limit(1);
  if (id) q = q.neq("id", id);
  const { data } = await q;
  return (data?.length ?? 0) > 0;
}

async function save(table, id, values) {
  const supabase = await createClient();
  return id
    ? supabase.from(table).update(values).eq("id", id)
    : supabase.from(table).insert({ ...values, active: true });
}

function dbError(error, field) {
  if (error.code === "23505") return { fieldErrors: { [field]: "This name is already used" } };
  // Messages raised by our database rules are already readable.
  return { error: error.message.replace(/^.*?: /, "") };
}

// ── Agreement types ──────────────────────────────────────────────

export async function saveAgreementType(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = z
    .object({ id: idField, name: nameField("agreement type"), default_cost: money(0) })
    .safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, ...values } = parsed.data;

  const supabase = await createClient();
  if (await isDuplicate(supabase, "agreement_types", "name", values.name, id)) {
    return { fieldErrors: { name: "This name is already used" } };
  }
  const { error } = await save("agreement_types", id, values);
  if (error) return dbError(error, "name");
  revalidatePath(PATH);
  return { ok: true, message: `${id ? "Saved" : "Added"} ${values.name}` };
}

// ── Payment types (financial heads) ──────────────────────────────

export async function saveFinancialHead(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = z
    .object({
      id: idField,
      name: nameField("payment type"),
      category: z.enum(["case_fee", "expense"]).optional(),
      default_amount: money(null),
    })
    .safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, category, ...values } = parsed.data;

  const supabase = await createClient();
  if (await isDuplicate(supabase, "financial_heads", "name", values.name, id)) {
    return { fieldErrors: { name: "This name is already used" } };
  }
  // New types are always expenses; case fees are built in and fixed.
  const { error } = await save("financial_heads", id, id ? values : { ...values, category: category ?? "expense" });
  if (error) return dbError(error, "name");
  revalidatePath(PATH);
  return { ok: true, message: `${id ? "Saved" : "Added"} ${values.name}` };
}

// ── Payment modes ────────────────────────────────────────────────

export async function savePaymentMode(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = z.object({ id: idField, name: nameField("payment mode") }).safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, ...values } = parsed.data;

  const supabase = await createClient();
  if (await isDuplicate(supabase, "payment_modes", "name", values.name, id)) {
    return { fieldErrors: { name: "This name is already used" } };
  }
  const { error } = await save("payment_modes", id, values);
  if (error) return dbError(error, "name");
  revalidatePath(PATH);
  return { ok: true, message: `${id ? "Saved" : "Added"} ${values.name}` };
}

// ── Document types ───────────────────────────────────────────────

const FOLDERS = ["drafts", "accounts", "registration", "other"];

const slug = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "type";

export async function saveDocumentType(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = z
    .object({
      id: idField,
      label: nameField("document type"),
      folder: z.enum(FOLDERS, { message: "Choose a folder" }).optional(),
    })
    .safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, label, folder } = parsed.data;

  const supabase = await createClient();
  if (await isDuplicate(supabase, "document_types", "label", label, id)) {
    return { fieldErrors: { label: "This name is already used" } };
  }

  if (id) {
    const { error } = await supabase.from("document_types").update({ label }).eq("id", id);
    if (error) return dbError(error, "label");
  } else {
    if (!folder) return { fieldErrors: { folder: "Choose a folder" } };
    // The code is internal; make a unique one from the label.
    const base = slug(label);
    const { data: taken } = await supabase.from("document_types").select("code").like("code", `${base}%`);
    const used = new Set((taken ?? []).map((t) => t.code));
    let code = base;
    for (let i = 2; used.has(code); i++) code = `${base}_${i}`;
    const { error } = await supabase.from("document_types").insert({ code, label, folder, active: true });
    if (error) return dbError(error, "label");
  }
  revalidatePath(PATH);
  return { ok: true, message: `${id ? "Saved" : "Added"} ${label}` };
}

// ── Activate / deactivate (all four) ─────────────────────────────

const TABLES = ["agreement_types", "financial_heads", "payment_modes", "document_types"];

export async function setMasterActive(table, id, active) {
  await requirePerm("admin.access");
  if (!TABLES.includes(table) || !z.uuid().safeParse(id).success) return { error: "Invalid item" };

  const supabase = await createClient();
  const { error } = await supabase.from(table).update({ active: Boolean(active) }).eq("id", id);
  if (error) return dbError(error, "name");
  revalidatePath(PATH);
  return { ok: true };
}
