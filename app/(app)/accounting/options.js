import "server-only";

/** Active payment types and modes for the record form. */
export async function loadLedgerOptions(supabase) {
  const [{ data: heads }, { data: modes }] = await Promise.all([
    supabase.from("financial_heads").select("id, name, code, category").eq("active", true).or("code.is.null,code.neq.document_copy").order("name"),
    supabase.from("payment_modes").select("id, name").eq("active", true).order("name"),
  ]);
  // Case fees first in the usual order of payment, then anything added later.
  const order = ["agreement_cost", "legal_fees", "stamp_duty", "registration_fee", "dhc", "certified_copy"];
  const rank = (h) => (order.includes(h.code) ? order.indexOf(h.code) : order.length);
  return {
    heads: (heads ?? []).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
    modes: modes ?? [],
  };
}
