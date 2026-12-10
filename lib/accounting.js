// Labels and small helpers for Accounting.

export const TXN_TYPES = {
  received: { label: "Received", tone: "green", hint: "Money from the client" },
  paid: { label: "Paid", tone: "blue", hint: "Govt fees paid for the case" },
  expense: { label: "Expense", tone: "amber", hint: "Office costs for the case" },
};

/** Received / Paid use case-fee payment types; Expense uses expense types. */
export const headCategoryFor = (txnType) => (txnType === "expense" ? "expense" : "case_fee");

/** Which proof a payment type usually comes with (Drive document type). */
export function proofTypeFor(headCode, txnType) {
  if (txnType === "expense") return "expense_proof";
  if (headCode === "dhc") return "dhc_challan";
  if (headCode === "stamp_duty" || headCode === "registration_fee") return "stamp_duty_challan";
  if (headCode === "certified_copy") return "certified_copy_challan";
  return "payment_proof";
}

/** Charges that make up what the client owes. */
export const CHARGES = [
  ["agreement_cost", "Agreement cost"],
  ["legal_fees", "Legal fees"],
  ["stamp_duty", "Stamp duty"],
  ["registration_fee", "Registration fee"],
  ["dhc", "DHC"],
];

/** Govt fees the office pays on the client's behalf. */
export const GOVT_FEES = [
  ["stamp_duty", "Stamp duty"],
  ["registration_fee", "Registration fee"],
  ["dhc", "DHC"],
  ["certified_copy", "Certified copy"],
];

export function caseOptionLabel(c) {
  const flat = [c.wing, c.flat_no].filter(Boolean).join("-");
  const first = (c.purchaser_names || "").split(", ")[0];
  return `${c.case_no} · ${c.project_name} ${flat}${first ? ` · ${first}` : ""}`;
}
