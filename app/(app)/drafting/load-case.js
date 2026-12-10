import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** One case with everything the case pages show. null if not found / not allowed. */
export async function loadCase(id) {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();

  const { data: c } = await supabase
    .from("drafts")
    .select(`
      id, case_no, project_id, wing, flat_no, agreement_type_id, status, registration_status, created_at, updated_at,
      project:projects(id, name, builder_name, office:offices(name)),
      agreement_type:agreement_types(name),
      draft_by_profile:profiles!drafts_draft_by_fkey(name),
      purchasers:draft_purchasers(id, name, email, whatsapp, sort_order),
      financials:draft_financials(agreement_cost, legal_fees, govt_value, stamp_duty, registration_fee, dhc)
    `)
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;

  const fin = Array.isArray(c.financials) ? c.financials[0] : c.financials;
  return {
    ...c,
    purchasers: [...(c.purchasers ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    financials: fin ?? null,
  };
}
