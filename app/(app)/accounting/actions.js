"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth/session";
import { fieldErrors, formObject, optionalText } from "@/lib/validation/common";
import { todayIST } from "@/lib/dates";

/** "3,00,000" / "₹ 300000.50" → 300000.5; "" → 0 */
const money = (label, { required = false } = {}) =>
  z
    .string()
    .transform((v) => v.replace(/[,₹\s]/g, ""))
    .refine((v) => (required ? v !== "" : true), `Enter the ${label}`)
    .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v), `Enter the ${label} like 25000 or 25000.50`)
    .transform((v) => (v === "" ? 0 : Number(v)));

/** Shorten DB-raised messages ("ERROR: P0001: msg" → "msg"). */
const clean = (m) => m.replace(/^.*?:\s(?=[A-Z])/, "");

function refresh(draftId) {
  revalidatePath("/accounting");
  revalidatePath(`/accounting/${draftId}`);
  revalidatePath(`/drafting/${draftId}`);
}

// ── Financial details (what the client owes) ───────────────────────

const financialsSchema = z.object({
  draft_id: z.uuid(),
  agreement_cost: money("agreement cost"),
  legal_fees: money("legal fees"),
  govt_value: money("govt value"),
  stamp_duty: money("stamp duty"),
  registration_fee: money("registration fee"),
  dhc: money("DHC"),
});

export async function saveFinancials(_prev, formData) {
  await requirePerm("accounting.view");
  const parsed = financialsSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { draft_id, ...values } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.from("draft_financials").update(values).eq("draft_id", draft_id).select("draft_id");
  if (error) return { error: clean(error.message) };
  if (!data?.length) return { error: "This case wasn't found or you can't change it." };

  refresh(draft_id);
  return { ok: true, message: "Financial details saved" };
}

// ── Ledger ─────────────────────────────────────────────────────────

const txnSchema = z
  .object({
    draft_id: z.uuid({ message: "Choose a case" }),
    txn_date: z.iso.date({ message: "Choose a date" }),
    txn_type: z.enum(["received", "paid", "expense"], { message: "Choose received, paid or expense" }),
    head_id: z.uuid({ message: "Choose a payment type" }),
    payment_mode_id: z.uuid({ message: "Choose a payment mode" }),
    amount: money("amount", { required: true }).refine((v) => v > 0, "Amount must be more than 0"),
    reference_note: optionalText(300),
  })
  .refine((t) => t.txn_date <= todayIST(), { message: "The date can't be in the future", path: ["txn_date"] });

export async function addTransaction(_prev, formData) {
  await requirePerm("accounting.view");
  const parsed = txnSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("financial_transactions").insert(parsed.data);
  if (error) return { error: clean(error.message) };

  // Proof files: saved once Google Drive is connected (see lib/integrations.js).
  refresh(parsed.data.draft_id);
  return { ok: true, message: "Record added" };
}

const reverseSchema = z.object({
  reverses_id: z.uuid(),
  draft_id: z.uuid(),
  reference_note: z.string().trim().min(3, "Say why this entry is being reversed").max(300),
});

export async function reverseTransaction(_prev, formData) {
  await requirePerm("accounting.view");
  const parsed = reverseSchema.safeParse(formObject(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { reverses_id, draft_id, reference_note } = parsed.data;

  // Amount, type, payment type and mode are copied from the original by
  // the database (check_transaction); these values only satisfy NOT NULL.
  const supabase = await createClient();
  const { data: orig } = await supabase.from("financial_transactions").select("head_id, txn_type, amount").eq("id", reverses_id).single();
  if (!orig) return { error: "Entry not found" };

  const { error } = await supabase.from("financial_transactions").insert({
    draft_id,
    reverses_id,
    head_id: orig.head_id,
    txn_type: orig.txn_type,
    amount: -orig.amount,
    txn_date: todayIST(),
    reference_note,
  });
  if (error) {
    if (error.code === "23505") return { error: "This entry has already been reversed." };
    return { error: clean(error.message) };
  }

  refresh(draft_id);
  return { ok: true, message: "Entry reversed" };
}
