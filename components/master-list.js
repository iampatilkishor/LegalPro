"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { Ban, Lock, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import Sheet from "@/components/sheet";
import { Alert, Badge, Button, EmptyState, Input } from "@/components/ui";

/**
 * Generic list for simple master data (name + a few fields).
 * Table on tablet/desktop, cards on phones.
 *
 * columns: [{ key, label, render?(item), className? }]  (first column = title)
 * renderForm({ item, fieldErrors }) → form fields
 * isLocked(item) → string reason if it can only be renamed, else falsy
 */
export default function MasterList({
  items,
  noun,
  columns,
  searchKeys,
  saveAction,
  onToggle,
  renderForm,
  isLocked = () => null,
  canAdd = true,
  addLabel,
  emptyText,
}) {
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => (showInactive || i.active) && (!q || searchKeys.some((k) => String(i[k] ?? "").toLowerCase().includes(q))))
      .sort((a, b) => Number(b.active) - Number(a.active));
  }, [items, query, showInactive, searchKeys]);
  const inactiveCount = items.filter((i) => !i.active).length;

  const close = useCallback((msg) => {
    setEditing(null);
    if (msg) setNotice({ tone: "green", text: msg });
  }, []);

  const title = (i) => columns[0].render?.(i) ?? i[columns[0].key];

  const toggle = (item) => {
    const name = item.name ?? item.label;
    if (!window.confirm(`${item.active ? "Deactivate" : "Reactivate"} ${name}?${item.active ? " It won't appear in new forms; old records keep it." : ""}`)) return;
    startTransition(async () => {
      const res = await onToggle(item.id, !item.active);
      setNotice(res.error ? { tone: "red", text: res.error } : { tone: "green", text: `${name} ${item.active ? "deactivated" : "reactivated"}` });
    });
  };

  const actions = (item, stretch) => {
    const locked = isLocked(item);
    return (
      <div className={`flex gap-2 ${stretch ? "[&>*]:flex-1" : "justify-end"}`}>
        <Button variant="secondary" size="sm" onClick={() => setEditing(item)} aria-label={`Edit ${item.name ?? item.label}`}>
          <Pencil size={14} /> {locked ? "Rename" : "Edit"}
        </Button>
        {!locked && (
          <Button variant={item.active ? "danger" : "secondary"} size="sm" onClick={() => toggle(item)} disabled={pending}>
            {item.active ? <><Ban size={14} /> Deactivate</> : <><RotateCcw size={14} /> Reactivate</>}
          </Button>
        )}
      </div>
    );
  };

  const status = (item) => {
    const locked = isLocked(item);
    return (
      <div className="flex flex-wrap items-center gap-1">
        {item.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}
        {locked && (
          <span title={locked}>
            <Badge tone="slate"><Lock size={11} className="mr-1" />Built-in</Badge>
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input name={`search-${noun}`} type="search" placeholder={`Search ${noun}s`} value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" aria-label={`Search ${noun}s`} />
        </div>
        {canAdd && (
          <Button onClick={() => setEditing({})} className="shrink-0">
            <Plus size={16} /> {addLabel ?? `Add ${noun}`}
          </Button>
        )}
      </div>

      {inactiveCount > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Show deactivated ({inactiveCount})
        </label>
      )}

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {visible.length === 0 ? (
        <EmptyState title={items.length ? `No ${noun}s match` : `No ${noun}s yet`}>{!items.length && emptyText}</EmptyState>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} className={`px-4 py-3 font-medium ${c.className ?? ""}`}>{c.label}</th>
                  ))}
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((item) => (
                  <tr key={item.id} className={item.active ? "" : "bg-slate-50/60 text-slate-500"}>
                    {columns.map((c, i) => (
                      <td key={c.key} className={`px-4 py-3 ${i === 0 ? "font-medium text-slate-900" : ""} ${c.className ?? ""}`}>
                        {c.render ? c.render(item) : item[c.key] ?? "—"}
                      </td>
                    ))}
                    <td className="px-4 py-3">{status(item)}</td>
                    <td className="px-4 py-3">{actions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {visible.map((item) => (
              <li key={item.id} className={`rounded-2xl border border-slate-200 p-4 ${item.active ? "bg-white" : "bg-slate-50 text-slate-500"}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-medium text-slate-900">{title(item)}</p>
                  <div className="shrink-0">{status(item)}</div>
                </div>
                {columns.length > 1 && (
                  <dl className="mt-2 space-y-1 text-sm">
                    {columns.slice(1).map((c) => (
                      <div key={c.key} className="flex justify-between gap-3">
                        <dt className="text-slate-500">{c.label}</dt>
                        <dd className="text-right">{c.render ? c.render(item) : item[c.key] ?? "—"}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="mt-3 border-t border-slate-100 pt-3">{actions(item, true)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet open={editing !== null} onClose={() => close()} title={editing?.id ? (isLocked(editing) ? `Rename ${noun}` : `Edit ${noun}`) : addLabel ?? `Add ${noun}`}>
        {editing !== null && (
          <MasterForm key={editing.id ?? "new"} item={editing} saveAction={saveAction} renderForm={renderForm} locked={editing.id ? isLocked(editing) : null} onDone={close} />
        )}
      </Sheet>
    </div>
  );
}

function MasterForm({ item, saveAction, renderForm, locked, onDone }) {
  const [state, action, pending] = useFormAction(saveAction, null);
  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form onSubmit={action} className="space-y-4">
      <input type="hidden" name="id" value={item.id ?? ""} />
      {locked && <Alert tone="amber">{locked}</Alert>}
      {renderForm({ item, fieldErrors: state?.fieldErrors ?? {}, locked })}
      {state?.error && <Alert>{state.error}</Alert>}
      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : item.id ? "Save changes" : "Add"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} className="flex-1 sm:flex-none">
          Cancel
        </Button>
      </div>
    </form>
  );
}
