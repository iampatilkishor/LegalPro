"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { ArrowLeft, Ban, Mail, MapPin, MessageCircle, Pencil, Plus, RotateCcw, Star, Trash2 } from "lucide-react";
import Sheet from "@/components/sheet";
import { Alert, Badge, Button, EmptyState, Field, Input, Select } from "@/components/ui";
import { useFormAction } from "@/lib/use-form-action";
import { formatDate, inr } from "@/lib/dates";
import ProjectForm from "../project-form";
import { addRate, removeContact, removeRate, saveContact, setProjectActive } from "../actions";

export default function ProjectDetailView({ project, offices, contacts, rateRows, activeTypes, today, isNew }) {
  const [panel, setPanel] = useState(null); // {kind:'details'|'contact'|'rate', item?}
  const [notice, setNotice] = useState(isNew ? { tone: "green", text: "Project added. Now add builder contacts and any project rates." } : null);
  const [pending, startTransition] = useTransition();

  const close = useCallback((res) => {
    setPanel(null);
    const msg = typeof res === "string" ? res : res?.message;
    if (msg) setNotice({ tone: "green", text: msg });
  }, []);

  const run = (fn, okText) =>
    startTransition(async () => {
      const res = await fn();
      setNotice(res.error ? { tone: "red", text: res.error } : { tone: "green", text: okText });
    });

  const toggleActive = () => {
    if (!window.confirm(`${project.active ? "Deactivate" : "Reactivate"} ${project.name}?${project.active ? " It won't appear when creating new cases. Existing cases keep it." : ""}`)) return;
    run(() => setProjectActive(project.id, !project.active), `${project.name} ${project.active ? "deactivated" : "reactivated"}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link href="/admin/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft size={15} /> All projects
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{project.name}</h1>
              {project.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}
            </div>
            {project.builder_name && <p className="mt-1 text-sm text-slate-500">{project.builder_name}</p>}
          </div>
          <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            <Button variant="secondary" onClick={() => setPanel({ kind: "details" })}>
              <Pencil size={15} /> Edit details
            </Button>
            <Button variant={project.active ? "danger" : "secondary"} onClick={toggleActive} disabled={pending}>
              {project.active ? <><Ban size={15} /> Deactivate</> : <><RotateCcw size={15} /> Reactivate</>}
            </Button>
          </div>
        </div>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {/* Details */}
      <Section title="Details">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Item label="Default SRO office">
            {project.office ? (
              <span className="inline-flex flex-wrap items-center gap-x-2">
                {project.office.name}
                {project.office.maps_url && (
                  <a href={project.office.maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                    <MapPin size={13} /> Maps
                  </a>
                )}
              </span>
            ) : (
              <span className="text-slate-400">Not set</span>
            )}
          </Item>
          <Item label="Site address">
            {project.address ? <span className="whitespace-pre-line">{project.address}</span> : <span className="text-slate-400">Not set</span>}
          </Item>
        </dl>
      </Section>

      {/* Contacts */}
      <Section
        title="Builder contacts"
        description="Drafts and updates for this project's flats are shared with these people."
        action={
          <Button size="sm" onClick={() => setPanel({ kind: "contact", item: {} })}>
            <Plus size={15} /> Add contact
          </Button>
        }
      >
        {contacts.length === 0 ? (
          <EmptyState title="No contacts yet">Add at least one person at the builder's office.</EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {contacts.map((c) => (
              <li key={c.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{c.name}</p>
                  {c.is_primary && (
                    <Badge tone="amber">
                      <Star size={11} className="mr-1" /> Main
                    </Badge>
                  )}
                </div>
                <div className="mt-1 space-y-0.5 text-sm">
                  {c.email && (
                    <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 break-all text-slate-600 hover:underline">
                      <Mail size={13} className="shrink-0" /> {c.email}
                    </a>
                  )}
                  {c.whatsapp && (
                    <a href={`https://wa.me/${c.whatsapp.replace(/^\+/, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-slate-600 hover:underline">
                      <MessageCircle size={13} className="shrink-0" /> {c.whatsapp}
                    </a>
                  )}
                </div>
                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3 [&>*]:flex-1">
                  <Button variant="secondary" size="sm" onClick={() => setPanel({ kind: "contact", item: c })} aria-label={`Edit ${c.name}`}>
                    <Pencil size={14} /> Edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={pending}
                    onClick={() => window.confirm(`Remove ${c.name} from this project?`) && run(() => removeContact(c.id, project.id), `Removed ${c.name}`)}
                    aria-label={`Remove ${c.name}`}
                  >
                    <Trash2 size={14} /> Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Rates */}
      <Section
        title="Agreement rates for this project"
        description="Overrides the default cost from Fee Masters. A new rate applies to cases created from its start date; existing cases keep their cost."
        action={
          activeTypes.length > 0 && (
            <Button size="sm" onClick={() => setPanel({ kind: "rate" })}>
              <Plus size={15} /> Add rate
            </Button>
          )
        }
      >
        {rateRows.length === 0 ? (
          <EmptyState title="No agreement types yet">
            Add agreement types in <Link href="/admin/fee-masters" className="text-brand-700 underline">Fee Masters</Link> first.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rateRows.map(({ type, current, upcoming, history }) => (
              <li key={type.id} className="p-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <p className="font-medium">
                    {type.name} {!type.active && <span className="text-xs font-normal text-slate-400">(deactivated)</span>}
                  </p>
                  <p className="text-sm">
                    {current ? (
                      <>
                        <span className="font-semibold">{inr(current.cost)}</span>{" "}
                        <span className="text-slate-500">since {formatDate(current.effective_from)}</span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">{inr(type.default_cost)}</span>{" "}
                        <span className="text-slate-500">default</span>
                      </>
                    )}
                  </p>
                </div>
                {current && <p className="mt-0.5 text-xs text-slate-500">Default is {inr(type.default_cost)}</p>}

                {upcoming.map((r) => (
                  <div key={r.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium">{inr(r.cost)}</span> from {formatDate(r.effective_from)} <Badge tone="blue">Upcoming</Badge>
                    </span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-red-700 hover:underline disabled:opacity-60"
                      disabled={pending}
                      onClick={() => window.confirm("Remove this upcoming rate?") && run(() => removeRate(r.id, project.id), "Upcoming rate removed")}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                ))}

                {history.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-slate-500">Earlier rates ({history.length})</summary>
                    <ul className="mt-1 space-y-0.5 text-slate-600">
                      {history.map((r) => (
                        <li key={r.id}>
                          {inr(r.cost)} from {formatDate(r.effective_from)}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Sheet open={panel?.kind === "details"} onClose={() => close()} title="Edit project">
        {panel?.kind === "details" && <ProjectForm project={project} offices={offices} onDone={close} />}
      </Sheet>
      <Sheet open={panel?.kind === "contact"} onClose={() => close()} title={panel?.item?.id ? "Edit contact" : "Add builder contact"}>
        {panel?.kind === "contact" && (
          <ContactForm key={panel.item.id ?? "new"} contact={panel.item} projectId={project.id} isFirst={contacts.length === 0} onDone={close} />
        )}
      </Sheet>
      <Sheet open={panel?.kind === "rate"} onClose={() => close()} title="Add project rate">
        {panel?.kind === "rate" && <RateForm projectId={project.id} types={activeTypes} today={today} onDone={close} />}
      </Sheet>
    </div>
  );
}

function Section({ title, description, action, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Item({ label, children }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function FormButtons({ pending, label, onCancel }) {
  return (
    <div className="flex gap-2 pt-2">
      <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
        {pending ? "Saving…" : label}
      </Button>
      <Button type="button" variant="secondary" onClick={onCancel} className="flex-1 sm:flex-none">
        Cancel
      </Button>
    </div>
  );
}

function ContactForm({ contact, projectId, isFirst, onDone }) {
  const [state, onSubmit, pending] = useFormAction(saveContact);
  const fe = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={contact.id ?? ""} />
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Name" name="name" error={fe.name}>
        <Input name="name" defaultValue={contact.name ?? ""} error={fe.name} required />
      </Field>
      <Field label="Email" name="email" error={fe.email}>
        <Input name="email" type="email" defaultValue={contact.email ?? ""} error={fe.email} />
      </Field>
      <Field label="WhatsApp number" name="whatsapp" error={fe.whatsapp} hint="Email, WhatsApp or both">
        <Input name="whatsapp" type="tel" inputMode="tel" defaultValue={contact.whatsapp ?? ""} error={fe.whatsapp} placeholder="98765 43210" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_primary" defaultChecked={contact.is_primary ?? isFirst} className="h-4 w-4 rounded border-slate-300" />
        Main contact for this project
      </label>
      {state?.error && <Alert>{state.error}</Alert>}
      <FormButtons pending={pending} label={contact.id ? "Save changes" : "Add contact"} onCancel={() => onDone()} />
    </form>
  );
}

function RateForm({ projectId, types, today, onDone }) {
  const [state, onSubmit, pending] = useFormAction(addRate);
  const [typeId, setTypeId] = useState(types[0]?.id ?? "");
  const fe = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);
  const selected = types.find((t) => t.id === typeId);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Agreement type" name="agreement_type_id" error={fe.agreement_type_id} hint={selected ? `Default cost: ${inr(selected.default_cost)}` : undefined}>
        <Select name="agreement_type_id" value={typeId} onChange={(e) => setTypeId(e.target.value)} error={fe.agreement_type_id}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Cost for this project (₹)" name="cost" error={fe.cost}>
        <Input name="cost" inputMode="decimal" error={fe.cost} placeholder="4500" required />
      </Field>
      <Field label="Starts from" name="effective_from" error={fe.effective_from} hint="Cases created from this date use the new cost.">
        <Input name="effective_from" type="date" min={today} defaultValue={today} error={fe.effective_from} required />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      <FormButtons pending={pending} label="Add rate" onCancel={() => onDone()} />
    </form>
  );
}
