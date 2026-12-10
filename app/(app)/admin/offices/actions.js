"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth/session";
import { fieldErrors, formObject, optionalMapsUrl, optionalText } from "@/lib/validation/common";

const PATH = "/admin/offices";

const officeSchema = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(2, "Enter the office name").max(120),
  code: optionalText(30).transform((v) => (v ? v.toUpperCase() : v)),
  district: optionalText(80),
  address: optionalText(500),
  maps_url: optionalMapsUrl,
});

export async function saveOffice(_prev, formData) {
  await requirePerm("admin.access");
  const parsed = officeSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { id, ...values } = parsed.data;

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("offices").update(values).eq("id", id)
    : await supabase.from("offices").insert({ ...values, active: true });

  if (error) {
    if (error.code === "23505") return { fieldErrors: { code: "Another office already uses this code" } };
    return { error: error.message };
  }

  revalidatePath(PATH);
  return { ok: true, message: id ? `Saved ${values.name}` : `Added ${values.name}` };
}

export async function setOfficeActive(id, active) {
  await requirePerm("admin.access");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid office" };

  const supabase = await createClient();
  const { error } = await supabase.from("offices").update({ active }).eq("id", id);
  if (error) return { error: error.message };

  revalidatePath(PATH);
  return { ok: true };
}
