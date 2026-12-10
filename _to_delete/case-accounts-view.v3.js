"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FileText, Pencil, Undo2 } from "lucide-react";
import Modal from "@/components/modal";
import { Alert, Badge, Button, EmptyState, Field, Input } from "@/components/ui";
import { useFormAction } from "@/lib/use-form-action";
import { CASE_STATUS, flatLabel } from "@/lib/case-status";
import { CHARGES, GOVT_FEES, TXN_TYPES } from "@/lib/accounting";
import { formatDate, inr } from "@/lib/dates";
import AddRecordButton from "../add-record-button";
import { reverseTransaction, saveFinancials } from "../actions";

export default function CaseAccountsView({ c, fin, ledger, heads, modes, today, filesEnabled }) {
  const [popup, setPopup] = useState(null); // {kind:'financials'} | {kind:'reverse', entry}
  const [notice, setNotice] = useState(null);
  const locked = ["closed", "cancelled"].includes(c.status);
  const status = CASE_STATUS[c.status] ?? { label: c.status, tone: "slate" };

  const close = useCallback((res) => {
    setPopup(null);
    if (res?.message) setNotice(res.message);
  }, []);

  // ── Totals from the ledger (reversals are negative, so sums are net)
  const totalDue = CHARGES.reduce((s, [k]) => s + Number(fin[k]), 0);
  const sumOf = (type, code) =>
    ledger.filter((t) => t.txn_type === type && (!code || t.head?.code === code)).reduce((s, t) => s + Number(t.amount), 0);
  const received = sumOf("received");
  const balance = totalDue - received;
  // What can still be paid / received for each fee with an amount on the case.
  const FEE_CODES = ["agreement_cost", "legal_fees", "stamp_duty", "registration_fee", "dhc"];
  const leftFor = (type) => Object.fromEntries(FEE_CODES.map((code) => [code, Math.max(0, Number(fin[code]) - sumOf(type, code))]));
  const limits = { paid: leftFor("paid"), received: leftFor("received"), receivedTotal: Math.max(0, totalDue - received) };
  // Payment types with no amount on the case (added later in Fee Masters).
  const known = new Set([...CHARGES.map(([k]) => k), ...GOVT_FEES.map(([k]) => k)]);
  const otherRows = (type) => {
    const by = {};
    for (const t of ledger) {
      if (t.txn_type !== type || known.has(t.head?.code)) continue;
      const name = t.head?.name ?? "Other";
      by[name] = (by[name] ?? 0) + Number(t.amount);
    }
    return Object.entries(by).filter(([, v]) => v !== 0).map(([label, done]) => ({ code: label, label, done, need: null }));
  };
  const reversed = new Set(ledger.filter((t) => t.reverses_id).map((t) => t.reverses_id));
  const byId = Object.fromEntries(ledger.map((t) => [t.id, t]));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header */}
      <div>
        <Link href="/accounting" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft size={15} /> All cases
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{c.case_no}</h1>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {c.project_name} · Flat {flatLabel(c.wing, c.flat_no)} · {c.agreement_type_name}
            </p>
            <p className="truncate text-sm text-slate-500">{c.purchaser_names}</p>
          </div>
          <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            <Link href={`/drafting/${c.id}`} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText size={15} /> Case details
            </Link>
            <AddRecordButton draftId={c.id} heads={heads} modes={modes} today={today} filesEnabled={filesEnabled} limits={limits} />
          </div>
        </div>
      </div>

      {notice && <Alert tone="green">{notice}</Alert>}
      {locked && <Alert tone="amber">This case is {c.status}. Its amounts are locked; you can still add records (for example a refund) or reverse entries.</Alert>}

      {/* Money at a glance */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total due" value={inr(totalDue)} />
        <Stat label="Received" value={inr(received)} />
        <Stat label={balance < 0 ? "Received extra" : "Balance due"} value={inr(Math.abs(balance))} tone={balance > 0 ? "red" : balance < 0 ? "amber" : totalDue > 0 ? "green" : undefined} />
        <Stat label="Paid out + expenses" value={inr(sumOf("paid") + sumOf("expense"))} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Ledger */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-2">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">Ledger</h2>
            <p className="text-xs text-slate-500">Entries can't be edited. Reverse a wrong one and add it again.</p>
          </div>
          {ledger.length === 0 ? (
            <EmptyState title="No records yet">Add the first payment received, govt fee paid or expense.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {ledger.map((t) => {
                const type = TXN_TYPES[t.txn_type];
                const isReversal = Boolean(t.reverses_id);
                const wasReversed = reversed.has(t.id);
                return (
                  <li key={t.id} className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between ${wasReversed ? "opacity-60" : ""}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-medium ${wasReversed ? "line-through" : ""}`}>{t.head?.name}</span>
                        <Badge tone={type.tone}>{type.label}</Badge>
                        {isReversal && <Badge tone="red">Reversal</Badge>}
                        {wasReversed && <Badge tone="slate">Reversed</Badge>}
                      </div>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {formatDate(t.txn_date)}
                        {t.mode?.name && ` · ${t.mode.name}`}
                        {t.by?.name && ` · ${t.by.name}`}
                      </p>
                      {isReversal && byId[t.reverses_id] && (
                        <p className="text-sm text-slate-500">Undoes the {formatDate(byId[t.reverses_id].txn_date)} entry</p>
                      )}
                      {t.reference_note && <p className="mt-0.5 break-words text-sm text-slate-700">{t.reference_note}</p>}
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <span className={`font-semibold tabular-nums ${Number(t.amount) < 0 ? "text-red-700" : ""} ${wasReversed ? "line-through" : ""}`}>
                        {Number(t.amount) < 0 ? `−${inr(-t.amount)}` : inr(t.amount)}
                      </span>
                      {!isReversal && !wasReversed && (
                        <button type="button" onClick={() => setPopup({ kind: "reverse", entry: t })} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-red-700 hover:bg-red-50">
                          <Undo2 size={14} /> Reverse
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          {/* Financial details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">Financial details</h2>
              {!locked && (
                <Button size="sm" variant="secondary" onClick={() => setPopup({ kind: "financials" })}>
                  <Pencil size={14} /> Edit
                </Button>
              )}
            </div>
            <dl className="space-y-2 text-sm">
              {CHARGES.map(([k, label]) => (
                <Row key={k} label={label} value={inr(fin[k])} />
              ))}
              <div className="border-t border-slate-100 pt-2">
                <Row label="Govt value" value={inr(fin.govt_value)} muted />
              </div>
            </dl>
            {fin.editor?.name && <p className="mt-3 text-xs text-slate-500">Last changed by {fin.editor.name} on {formatDate(fin.updated_at)}</p>}
          </section>

          {/* Received from the client, fee by fee */}
          <FeeStatus
            title="Received from client"
            verb="received"
            rows={[
              ...CHARGES.map(([code, label]) => ({ code, label, done: sumOf("received", code), need: Number(fin[code]) })),
              ...otherRows("received"),
            ]}
          />

          {/* Paid to govt, fee by fee */}
          <FeeStatus
            title="Paid to govt"
            verb="paid"
            rows={[
              ...GOVT_FEES.map(([code, label]) => ({ code, label, done: sumOf("paid", code), need: code === "certified_copy" ? null : Number(fin[code]) })),
              ...otherRows("paid"),
            ]}
          />
        </div>
      </div>

      <Modal open={popup?.kind === "financials"} onClose={() => close(null)} title="Financial details" description={`${c.case_no} · what the client owes`}>
        <FinancialsForm draftId={c.id} fin={fin} onDone={close} />
      </Modal>
      <Modal open={popup?.kind === "reverse"} onClose={() => close(null)} title="Reverse entry" size="sm">
        {popup?.entry && <ReverseForm draftId={c.id} entry={popup.entry} onDone={close} />}
      </Modal>
    </div>
  );
}

function FinancialsForm({ draftId, fin, onDone }) {
  const [state, onSubmit, pending] = useFormAction(saveFinancials);
  const err = (k) => state?.fieldErrors?.[k];
  useEffect(() => {
    if (state?.ok) onDone(state);
  }, [state, onDone]);

  const fields = [...CHARGES, ["govt_value", "Govt value"]];
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="draft_id" value={draftId} />
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <Field key={k} label={`${label} (₹)`} name={k} error={err(k)}>
            <Input id={k} name={k} inputMode="decimal" defaultValue={Number(fin[k]) || ""} placeholder="0" error={err(k)} />
          </Field>
        ))}
      </div>
      <p className="text-xs text-slate-500">Total due = agreement cost + legal fees + stamp duty + registration fee + DHC. Govt value is for reference only.</p>
      <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="secondary" onClick={() => onDone(null)}>Cancel</Button>
      </div>
    </form>
  );
}

function ReverseForm({ draftId, entry, onDone }) {
  const [state, onSubmit, pending] = useFormAction(reverseTransaction);
  useEffect(() => {
    if (state?.ok) onDone(state);
  }, [state, onDone]);

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {state?.error && <Alert>{state.error}</Alert>}
      <input type="hidden" name="reverses_id" value={entry.id} />
      <input type="hidden" name="draft_id" value={draftId} />
      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        <p className="font-medium">{entry.head?.name} · {TXN_TYPES[entry.txn_type].label}</p>
        <p className="text-slate-600">{inr(entry.amount)} on {formatDate(entry.txn_date)}{entry.mode?.name && ` · ${entry.mode.name}`}</p>
      </div>
      <p className="text-sm text-slate-600">A reversal entry of −{inr(entry.amount)} is added today. The original stays in the ledger, marked reversed.</p>
      <Field label="Reason" name="reference_note" error={state?.fieldErrors?.reference_note}>
        <Input id="reference_note" name="reference_note" maxLength={300} placeholder="e.g. Wrong amount entered" error={state?.fieldErrors?.reference_note} />
      </Field>
      <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        <Button type="submit" variant="danger" disabled={pending}>{pending ? "Reversing…" : "Reverse entry"}</Button>
        <Button type="button" variant="secondary" onClick={() => onDone(null)}>Cancel</Button>
      </div>
    </form>
  );
}

function Stat({ label, value, tone }) {
  const color = tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : tone === "green" ? "text-emerald-700" : "";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

function Row({ label, value, muted }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`tabular-nums ${muted ? "text-slate-500" : "font-medium"}`}>{value}</dd>
    </div>
  );
}

/** One row per fee: how much is received / paid against its amount. */
function FeeStatus({ title, verb, rows }) {
  const done = verb === "paid" ? "Paid" : "Received";
  const partly = verb === "paid" ? "Partly paid" : "Partly received";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ul className="space-y-3 text-sm">
        {rows.map((r) => {
          const noAmount = r.need === null;
          const [text, tone] = noAmount
            ? r.done > 0 ? [done, "green"] : ["Pending", "slate"]
            : r.need === 0 ? ["Not needed", "slate"]
            : r.done >= r.need ? [done, "green"]
            : r.done > 0 ? [partly, "amber"]
            : ["Pending", "red"];
          return (
            <li key={r.code} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-slate-700">{r.label}</span>
                <span className="block text-xs tabular-nums text-slate-500">
                  {inr(r.done)} {verb}{!noAmount && r.need > 0 && ` of ${inr(r.need)}`}
                </span>
              </span>
              <Badge tone={tone}>{text}</Badge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
