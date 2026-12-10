"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Search } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { useFormAction } from "@/lib/use-form-action";
import { inr } from "@/lib/dates";
import { TXN_TYPES, caseOptionLabel, headCategoryFor, proofTypeFor } from "@/lib/accounting";
import { addTransaction } from "./actions";

const PROOF_LABELS = {
  dhc_challan: "DHC challan",
  stamp_duty_challan: "Stamp duty / registration proof",
  certified_copy_challan: "Certified copy challan",
  payment_proof: "Payment proof",
  expense_proof: "Expense proof",
};

/**
 * Add a ledger record. Used in a popup on the Accounting list (with a case
 * picker) and on a case's accounts page (case fixed).
 */
export default function TransactionForm({ draftId, cases, heads, modes, today, filesEnabled, limits, onDone }) {
  const [state, onSubmit, pending] = useFormAction(addTransaction);
  const [type, setType] = useState("received");
  const [headId, setHeadId] = useState("");
  const [caseQuery, setCaseQuery] = useState("");
  const [caseId, setCaseId] = useState(draftId ?? "");
  const [file, setFile] = useState(null);
  const err = (k) => state?.fieldErrors?.[k];

  useEffect(() => {
    if (state?.ok) onDone(state);
  }, [state, onDone]);

  const typeHeads = useMemo(() => heads.filter((h) => h.category === headCategoryFor(type)), [heads, type]);
  const head = heads.find((h) => h.id === headId);
  // Changing the type clears a payment type that no longer fits.
  useEffect(() => {
    if (headId && !typeHeads.some((h) => h.id === headId)) setHeadId("");
  }, [typeHeads, headId]);

  const shownCases = useMemo(() => {
    if (!cases) return [];
    const q = caseQuery.trim().toLowerCase();
    const list = q ? cases.filter((c) => caseOptionLabel(c).toLowerCase().includes(q)) : cases;
    // Keep the chosen case in the list even if the search hides it.
    const chosen = cases.find((c) => c.draft_id === caseId);
    return chosen && !list.includes(chosen) ? [chosen, ...list] : list;
  }, [cases, caseQuery, caseId]);

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}

      {cases ? (
        <Field label="Case" name="draft_id" error={err("draft_id")}>
          <div className="space-y-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input type="search" value={caseQuery} onChange={(e) => setCaseQuery(e.target.value)} placeholder="Search case no., flat or purchaser" className="pl-9" aria-label="Search cases" />
            </div>
            <Select id="draft_id" name="draft_id" value={caseId} onChange={(e) => setCaseId(e.target.value)} error={err("draft_id")}>
              <option value="">{shownCases.length ? "Choose a case" : "No matching cases"}</option>
              {shownCases.map((c) => (
                <option key={c.draft_id} value={c.draft_id}>{caseOptionLabel(c)}</option>
              ))}
            </Select>
          </div>
        </Field>
      ) : (
        <input type="hidden" name="draft_id" value={draftId} />
      )}

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Transaction type</legend>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(TXN_TYPES).map(([v, t]) => (
            <label key={v} className={`flex h-10 cursor-pointer items-center justify-center rounded-lg border text-sm ${type === v ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}>
              <input type="radio" name="txn_type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">{TXN_TYPES[type].hint}</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Payment type" name="head_id" error={err("head_id")}>
          <Select id="head_id" name="head_id" value={headId} onChange={(e) => setHeadId(e.target.value)} error={err("head_id")}>
            <option value="">Choose</option>
            {typeHeads.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Amount (₹)" name="amount" error={err("amount")} hint={limitHint(limits, type, head)}>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="25000" error={err("amount")} />
        </Field>
        <Field label="Date" name="txn_date" error={err("txn_date")}>
          <Input id="txn_date" name="txn_date" type="date" defaultValue={today} max={today} error={err("txn_date")} />
        </Field>
        <Field label="Payment mode" name="payment_mode_id" error={err("payment_mode_id")}>
          <Select id="payment_mode_id" name="payment_mode_id" defaultValue="" error={err("payment_mode_id")}>
            <option value="">Choose</option>
            {modes.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Reference / note" name="reference_note" error={err("reference_note")} hint="Cheque no., UTR, receipt no. or anything useful">
        <Input id="reference_note" name="reference_note" maxLength={300} error={err("reference_note")} />
      </Field>

      <Field label={`${PROOF_LABELS[proofTypeFor(head?.code, type)]} (optional)`} name="proof">
        <label className={`flex h-10 items-center gap-2 rounded-lg border border-dashed px-3 text-sm ${filesEnabled ? "cursor-pointer border-slate-300 hover:bg-slate-50" : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"}`}>
          <FileText size={15} className="shrink-0" />
          <span className="truncate">{file ? file.name : "Choose a file"}</span>
          <input id="proof" type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={!filesEnabled} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
        </label>
        {!filesEnabled && <p className="mt-1 text-xs text-amber-700">Proof uploads switch on once Google Drive is connected.</p>}
      </Field>

      <div className="flex gap-2 pt-1 [&>*]:flex-1 sm:[&>*]:flex-none">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Add record"}</Button>
        <Button type="button" variant="secondary" onClick={() => onDone(null)}>Cancel</Button>
      </div>
    </form>
  );
}

/** "₹10,000 left to pay" under the amount, when the case is known. */
function limitHint(limits, type, head) {
  if (!limits || !head) return undefined;
  const left = limits[type]?.[head.code];
  if (left !== undefined) return `${inr(left)} left to ${type === "paid" ? "pay" : "receive"}`;
  if (type === "received") return `${inr(limits.receivedTotal)} left of the total due`;
  return undefined;
}
