"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus, Trash2, UserRound } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { inr } from "@/lib/dates";
import { saveCase } from "./actions";

const emptyPurchaser = () => ({ key: crypto.randomUUID(), id: "", name: "", email: "", whatsapp: "" });

/**
 * New / edit case. Purchasers are a growing list, so this form keeps its
 * own state and sends one object to the server, which saves everything
 * together (case, purchasers, amounts) or nothing.
 */
export default function CaseForm({ initial, options, draftByName, cancelHref }) {
  const editing = Boolean(initial?.id);
  const [values, setValues] = useState(() => ({
    project_id: initial?.project_id ?? "",
    wing: initial?.wing ?? "",
    flat_no: initial?.flat_no ?? "",
    agreement_type_id: initial?.agreement_type_id ?? "",
    govt_value: initial?.govt_value ?? "",
    stamp_duty: initial?.stamp_duty ?? "",
    registration_fee: initial?.registration_fee ?? "",
  }));
  const [purchasers, setPurchasers] = useState(() =>
    initial?.purchasers?.length ? initial.purchasers.map((p) => ({ key: p.id, id: p.id, name: p.name ?? "", email: p.email ?? "", whatsapp: p.whatsapp ?? "" })) : [emptyPurchaser()]
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const setP = (i, k) => (e) => setPurchasers((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: e.target.value } : p)));

  // Agreement cost preview: project rate if any, else the type's default.
  const type = options.types.find((t) => t.id === values.agreement_type_id);
  const projectRate = options.projectRates[`${values.project_id}:${values.agreement_type_id}`];
  const typeOrProjectChanged = editing && (values.project_id !== initial.project_id || values.agreement_type_id !== initial.agreement_type_id);
  const previewCost = !type ? null : editing && !typeOrProjectChanged ? initial.agreement_cost : projectRate ?? Number(type.default_cost);
  const costSource = !type ? "" : editing && !typeOrProjectChanged ? "Saved on this case" : projectRate !== undefined ? "This project's rate" : "Default from Fee Masters";

  const submit = (e) => {
    e.preventDefault();
    setFormError(null);
    startTransition(async () => {
      const res = await saveCase({ id: initial?.id ?? "", ...values, purchasers: purchasers.map(({ key, ...p }) => p) });
      // On success the server redirects to the case page.
      if (res?.fieldErrors) {
        setErrors(res.fieldErrors);
        document.querySelector("[data-error]")?.scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        setErrors({});
      }
      if (res?.error) setFormError(res.error);
    });
  };

  const err = (k) => errors[k];

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {/* Property */}
      <Card title="Property">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Project" name="project_id" error={err("project_id")}>
              <Select name="project_id" value={values.project_id} onChange={set("project_id")} error={err("project_id")} data-error={err("project_id") ? "" : undefined}>
                <option value="">Choose a project</option>
                {options.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.builder_name ? ` · ${p.builder_name}` : ""}{p.active ? "" : " (deactivated)"}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Wing" name="wing" error={err("wing")} hint="Optional">
            <Input name="wing" value={values.wing} onChange={set("wing")} error={err("wing")} placeholder="A" />
          </Field>
          <Field label="Flat / Shop no." name="flat_no" error={err("flat_no")}>
            <Input name="flat_no" value={values.flat_no} onChange={set("flat_no")} error={err("flat_no")} placeholder="101" data-error={err("flat_no") ? "" : undefined} />
          </Field>
        </div>
      </Card>

      {/* Purchasers */}
      <Card title="Purchasers" description="Everyone named on the agreement. Email or WhatsApp is used to share the draft.">
        {err("purchasers") && <p className="mb-3 text-sm text-red-600" data-error="">{err("purchasers")}</p>}
        <ol className="space-y-3">
          {purchasers.map((p, i) => (
            <li key={p.key} className="rounded-xl border border-slate-200 p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <UserRound size={15} /> Purchaser {i + 1}
                </span>
                {purchasers.length > 1 && (
                  <button type="button" onClick={() => setPurchasers((ps) => ps.filter((_, j) => j !== i))} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-red-700 hover:bg-red-50" aria-label={`Remove purchaser ${i + 1}`}>
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Full name" name={`p${i}-name`} error={err(`purchasers.${i}.name`)}>
                  <Input name={`p${i}-name`} value={p.name} onChange={setP(i, "name")} error={err(`purchasers.${i}.name`)} data-error={err(`purchasers.${i}.name`) ? "" : undefined} />
                </Field>
                <Field label="Email" name={`p${i}-email`} error={err(`purchasers.${i}.email`)}>
                  <Input name={`p${i}-email`} type="email" value={p.email} onChange={setP(i, "email")} error={err(`purchasers.${i}.email`)} />
                </Field>
                <Field label="WhatsApp" name={`p${i}-whatsapp`} error={err(`purchasers.${i}.whatsapp`)}>
                  <Input name={`p${i}-whatsapp`} type="tel" inputMode="tel" value={p.whatsapp} onChange={setP(i, "whatsapp")} error={err(`purchasers.${i}.whatsapp`)} placeholder="98765 43210" />
                </Field>
              </div>
            </li>
          ))}
        </ol>
        <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => setPurchasers((ps) => [...ps, emptyPurchaser()])}>
          <Plus size={15} /> Add purchaser
        </Button>
      </Card>

      {/* Agreement & fees */}
      <Card title="Agreement and fees">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type of agreement" name="agreement_type_id" error={err("agreement_type_id")}>
            <Select name="agreement_type_id" value={values.agreement_type_id} onChange={set("agreement_type_id")} error={err("agreement_type_id")} data-error={err("agreement_type_id") ? "" : undefined}>
              <option value="">Choose a type</option>
              {options.types.map((t) => (
                <option key={t.id} value={t.id}>{t.name}{t.active ? "" : " (deactivated)"}</option>
              ))}
            </Select>
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Agreement cost</p>
            <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm">
              {previewCost === null ? <span className="text-slate-400">Choose project and type</span> : <span className="font-medium">{inr(previewCost)}</span>}
            </div>
            {costSource && <p className="mt-1 text-xs text-slate-500">{costSource}. Accounts can adjust it later.</p>}
          </div>
          <Field label="Govt value (₹)" name="govt_value" error={err("govt_value")}>
            <Input name="govt_value" inputMode="decimal" value={values.govt_value} onChange={set("govt_value")} error={err("govt_value")} placeholder="5000000" />
          </Field>
          <Field label="Stamp duty (₹)" name="stamp_duty" error={err("stamp_duty")}>
            <Input name="stamp_duty" inputMode="decimal" value={values.stamp_duty} onChange={set("stamp_duty")} error={err("stamp_duty")} placeholder="300000" />
          </Field>
          <Field label="Registration fee (₹)" name="registration_fee" error={err("registration_fee")}>
            <Input name="registration_fee" inputMode="decimal" value={values.registration_fee} onChange={set("registration_fee")} error={err("registration_fee")} placeholder="30000" />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">Draft by</p>
            <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm">{draftByName}</div>
          </div>
        </div>
      </Card>

      {formError && <Alert>{formError}</Alert>}
      {Object.keys(errors).length > 0 && !formError && <Alert>Please fix the highlighted fields.</Alert>}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : editing ? "Save changes" : "Create case"}
        </Button>
        <Link href={cancelHref} className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:flex-none">
          Cancel
        </Link>
      </div>
    </form>
  );
}

function Card({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
