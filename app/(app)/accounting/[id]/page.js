import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { integrations } from "@/lib/integrations";
import { loadLedgerOptions } from "../options";
import CaseAccountsView from "./case-accounts-view";

export const metadata = { title: "Case accounts · LegalPro" };

export default async function CaseAccountsPage({ params }) {
  await requirePerm("accounting.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: c }, { data: fin }, { data: ledger }, options] = await Promise.all([
    supabase.from("case_list").select("id, case_no, status, project_name, wing, flat_no, agreement_type_name, purchaser_names").eq("id", id).maybeSingle(),
    supabase.from("draft_financials").select("agreement_cost, legal_fees, govt_value, stamp_duty, registration_fee, dhc, updated_at, editor:profiles!draft_financials_updated_by_fkey(name)").eq("draft_id", id).maybeSingle(),
    supabase
      .from("financial_transactions")
      .select("id, txn_date, txn_type, amount, reference_note, reverses_id, created_at, head:financial_heads(name, code), mode:payment_modes(name), by:profiles!financial_transactions_created_by_fkey(name)")
      .eq("draft_id", id)
      .order("txn_date", { ascending: false })
      .order("created_at", { ascending: false }),
    loadLedgerOptions(supabase),
  ]);
  if (!c || !fin) notFound();

  return (
    <CaseAccountsView
      c={c}
      fin={fin}
      ledger={ledger ?? []}
      heads={options.heads}
      modes={options.modes}
      today={todayIST()}
      filesEnabled={integrations.files}
    />
  );
}
