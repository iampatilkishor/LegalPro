"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { Ban, MapPin, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import Sheet from "@/components/sheet";
import { Alert, Badge, Button, EmptyState, Field, Input } from "@/components/ui";
import { saveOffice, setOfficeActive } from "./actions";

export default function OfficesView({ offices, projectCount }) {
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState(null); // null | {} (new) | office
  const [notice, setNotice] = useState(null);
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offices.filter(
      (o) =>
        (showInactive || o.active) &&
        (!q || [o.name, o.code, o.district, o.address].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [offices, query, showInactive]);

  const inactiveCount = offices.filter((o) => !o.active).length;

  const close = useCallback((msg) => {
    setEditing(null);
    if (msg) setNotice({ tone: "green", text: msg });
  }, []);

  const toggle = (o) => {
    const uses = projectCount[o.id] ?? 0;
    const warn = o.active && uses ? ` ${uses} project${uses > 1 ? "s use" : " uses"} it as default SRO; they keep it, but it won't appear in new selections.` : "";
    if (!window.confirm(`${o.active ? "Deactivate" : "Reactivate"} ${o.name}?${warn}`)) return;
    startTransition(async () => {
      const res = await setOfficeActive(o.id, !o.active);
      setNotice(res.error ? { tone: "red", text: res.error } : { tone: "green", text: `${o.name} ${o.active ? "deactivated" : "reactivated"}` });
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input name="search" type="search" placeholder="Search name, code, district or address" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" aria-label="Search offices" />
        </div>
        <Button onClick={() => setEditing({})} className="shrink-0">
          <Plus size={16} /> Add office
        </Button>
      </div>

      {inactiveCount > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Show deactivated ({inactiveCount})
        </label>
      )}

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {visible.length === 0 ? (
        <EmptyState title={offices.length ? "No offices match" : "No SRO offices yet"}>
          {offices.length ? "Try a different search." : "Add the Sub-Registrar offices you register documents at."}
        </EmptyState>
      ) : (
        // Cards on every screen size: an office is mostly an address, which reads
        // badly squeezed into a table column. Grid gets wider on bigger screens.
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((o) => (
            <li key={o.id} className={`flex flex-col rounded-2xl border border-slate-200 p-4 ${o.active ? "bg-white" : "bg-slate-50 text-slate-500"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{o.name}</p>
                  <p className="text-sm text-slate-500">
                    {[o.code, o.district].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {o.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}
                  {projectCount[o.id] > 0 && (
                    <span className="text-xs text-slate-500">{projectCount[o.id]} project{projectCount[o.id] > 1 ? "s" : ""}</span>
                  )}
                </div>
              </div>

              {o.address && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{o.address}</p>}

              {o.maps_url && (
                <a href={o.maps_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex w-fit items-center gap-1 text-sm text-brand-700 hover:underline">
                  <MapPin size={14} /> Open in Maps
                </a>
              )}

              <div className="mt-auto pt-3">
                <div className="flex gap-2 border-t border-slate-100 pt-3 [&>*]:flex-1">
                  <Button variant="secondary" size="sm" onClick={() => setEditing(o)} aria-label={`Edit ${o.name}`}>
                    <Pencil size={14} /> Edit
                  </Button>
                  <Button variant={o.active ? "danger" : "secondary"} size="sm" onClick={() => toggle(o)} disabled={pending}>
                    {o.active ? <><Ban size={14} /> Deactivate</> : <><RotateCcw size={14} /> Reactivate</>}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null} onClose={() => close()} title={editing?.id ? "Edit SRO office" : "Add SRO office"}>
        {editing !== null && <OfficeForm key={editing.id ?? "new"} office={editing} onDone={close} />}
      </Sheet>
    </div>
  );
}

function OfficeForm({ office, onDone }) {
  const [state, action, pending] = useFormAction(saveOffice, null);
  const fe = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form onSubmit={action} className="space-y-4">
      <input type="hidden" name="id" value={office.id ?? ""} />

      <Field label="Office name" name="name" error={fe.name}>
        <Input name="name" defaultValue={office.name ?? ""} error={fe.name} placeholder="e.g. Haveli 11 (Kothrud)" required />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Code" name="code" error={fe.code} hint="Optional">
          <Input name="code" defaultValue={office.code ?? ""} error={fe.code} placeholder="HVL-11" />
        </Field>
        <Field label="District / city" name="district" error={fe.district}>
          <Input name="district" defaultValue={office.district ?? ""} error={fe.district} placeholder="Pune" />
        </Field>
      </div>

      <Field label="Address" name="address" error={fe.address}>
        <textarea
          id="address"
          name="address"
          rows={3}
          defaultValue={office.address ?? ""}
          className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${fe.address ? "border-red-400" : "border-slate-300"}`}
        />
      </Field>

      <Field label="Google Maps link" name="maps_url" error={fe.maps_url} hint="In Google Maps: open the office → Share → Copy link">
        <Input name="maps_url" type="url" inputMode="url" defaultValue={office.maps_url ?? ""} error={fe.maps_url} placeholder="https://maps.app.goo.gl/…" />
      </Field>

      {state?.error && <Alert>{state.error}</Alert>}

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : office.id ? "Save changes" : "Add office"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} className="flex-1 sm:flex-none">
          Cancel
        </Button>
      </div>
    </form>
  );
}
