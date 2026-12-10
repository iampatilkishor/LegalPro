"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth/session";

const money = (label) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v ?? "").replace(/[,₹\s]/g, ""))
    .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v), `Enter ${label} like 300000 or 300000.50`)
    .transform((v) => (v === "" ? 0 : Number(v)));

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => v === "" || /^\+?\d{10,13}$/.test(v), "Enter a valid number");

const purchaserSchema = z.object({
  id: z.string().optional().default(""),
  name: z.string().trim().min(2, "Enter the purchaser's name").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email"),
  whatsapp: phone,
});

const caseSchema = z.object({
  id: z.string().optional().default(""),
  project_id: z.uuid({ message: "Choose a project" }),
  wing: z.string().trim().max(20).toUpperCase(),
  flat_no: z.string().trim().min(1, "Enter the flat / shop number").max(30).toUpperCase(),
  agreement_type_id: z.uuid({ message: "Choose the type of agreement" }),
  govt_value: money("the govt value"),
  stamp_duty: money("the stamp duty"),
  registration_fee: money("the registration fee"),
  purchasers: z.array(purchaserSchema).min(1, "Add at least one purchaser"),
});

/** errors → { field: msg, "purchasers.0.name": msg } */
function collectErrors(error) {
  const out = {};
  for (const i of error.issues) out[i.path.join(".")] ??= i.message;
  return out;
}

export async function saveCase(input) {
  await requirePerm("drafting.edit");
  const parsed = caseSchema.safeParse(input);
  if (!parsed.success) return { fieldErrors: collectErrors(parsed.error) };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_case", { payload: parsed.data });

  if (error) {
    if (error.code === "23505") {
      return { fieldErrors: { flat_no: "This flat already has an open case in this project" } };
    }
    return { error: error.message };
  }

  revalidatePath("/drafting");
  revalidatePath(`/drafting/${id}`);
  redirect(`/drafting/${id}?saved=${parsed.data.id ? "updated" : "created"}`);
}

export async function cancelCase(id) {
  await requirePerm("drafting.edit");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid case" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_case", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath("/drafting");
  revalidatePath(`/drafting/${id}`);
  return { ok: true };
}
