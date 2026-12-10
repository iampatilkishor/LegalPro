"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { Eye, EyeOff, KeyRound, Pencil, Plus, Search, Shuffle, UserCheck, UserX } from "lucide-react";
import Sheet from "@/components/sheet";
import { Alert, Badge, Button, EmptyState, Field, Input, Select } from "@/components/ui";
import { ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import { createUser, resetPassword, setUserActive, updateUser } from "./actions";

const ROLE_TONE = { admin: "violet", drafting: "blue", accounts: "amber", registration: "green" };

const ROLE_HELP = {
  admin: "Everything, including users and masters",
  drafting: "Drafting page only",
  accounts: "Drafting (view), accounting, appointments, meetings",
  registration: "Only cases assigned to them",
};

export default function UsersView({ users, meId }) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [panel, setPanel] = useState(null); // {mode:'add'|'edit'|'password', user?}
  const [notice, setNotice] = useState(null);
  const [pending, startTransition] = useTransition();

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter(
      (u) =>
        (showInactive || u.active) &&
        (!roleFilter || u.role === roleFilter) &&
        (!q || u.name.toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q))
    );
  }, [users, query, roleFilter, showInactive]);

  const inactiveCount = users.filter((u) => !u.active).length;

  const toggleActive = (u) => {
    const verb = u.active ? "Deactivate" : "Reactivate";
    if (!window.confirm(`${verb} ${u.name}?${u.active ? " They won't be able to sign in." : ""}`)) return;
    startTransition(async () => {
      const res = await setUserActive(u.id, !u.active);
      setNotice(res.error ? { tone: "red", text: res.error } : { tone: "green", text: `${u.name} ${u.active ? "deactivated" : "reactivated"}` });
    });
  };

  const closePanel = useCallback((msg) => {
    setPanel(null);
    if (msg) setNotice({ tone: "green", text: msg });
  }, []);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            name="search"
            type="search"
            placeholder="Search name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
            aria-label="Search users"
          />
        </div>
        <div className="flex gap-3">
          <Select name="role-filter" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role" className="sm:w-40">
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </Select>
          <Button onClick={() => setPanel({ mode: "add" })} className="shrink-0">
            <Plus size={16} /> Add user
          </Button>
        </div>
      </div>

      {inactiveCount > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Show deactivated ({inactiveCount})
        </label>
      )}

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      {visible.length === 0 ? (
        <EmptyState title={users.length ? "No users match" : "No users yet"}>
          {users.length ? "Try a different search or role." : "Add your first staff member."}
        </EmptyState>
      ) : (
        <>
          {/* Desktop / tablet: table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((u) => (
                  <tr key={u.id} className={u.active ? "" : "bg-slate-50/60 text-slate-500"}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {u.name} {u.id === meId && <span className="text-xs font-normal text-slate-400">(you)</span>}
                      </div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">{u.phone || "—"}</td>
                    <td className="px-4 py-3"><Badge tone={ROLE_TONE[u.role]}>{ROLE_LABELS[u.role]}</Badge></td>
                    <td className="px-4 py-3"><StatusBadge active={u.active} /></td>
                    <td className="px-4 py-3">
                      <RowActions u={u} meId={meId} pending={pending} onEdit={() => setPanel({ mode: "edit", user: u })} onPassword={() => setPanel({ mode: "password", user: u })} onToggle={() => toggleActive(u)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards */}
          <ul className="space-y-3 md:hidden">
            {visible.map((u) => (
              <li key={u.id} className={`rounded-2xl border border-slate-200 p-4 ${u.active ? "bg-white" : "bg-slate-50"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {u.name} {u.id === meId && <span className="text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="truncate text-sm text-slate-500">{u.email}</p>
                    {u.phone && <p className="text-sm text-slate-500">{u.phone}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABELS[u.role]}</Badge>
                    <StatusBadge active={u.active} />
                  </div>
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <RowActions u={u} meId={meId} pending={pending} onEdit={() => setPanel({ mode: "edit", user: u })} onPassword={() => setPanel({ mode: "password", user: u })} onToggle={() => toggleActive(u)} stretch />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet open={panel?.mode === "add"} onClose={() => closePanel()} title="Add user">
        <UserForm key="add" onDone={closePanel} />
      </Sheet>
      <Sheet open={panel?.mode === "edit"} onClose={() => closePanel()} title="Edit user">
        {panel?.mode === "edit" && <UserForm key={panel.user.id} user={panel.user} isMe={panel.user.id === meId} onDone={closePanel} />}
      </Sheet>
      <Sheet open={panel?.mode === "password"} onClose={() => closePanel()} title="Set new password">
        {panel?.mode === "password" && <PasswordForm key={panel.user.id} user={panel.user} onDone={closePanel} />}
      </Sheet>
    </div>
  );
}

function StatusBadge({ active }) {
  return active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>;
}

function RowActions({ u, meId, pending, onEdit, onPassword, onToggle, stretch }) {
  const cls = stretch ? "flex-1" : "";
  return (
    <div className={`flex gap-2 ${stretch ? "" : "justify-end"}`}>
      <Button variant="secondary" size="sm" onClick={onEdit} className={cls} aria-label={`Edit ${u.name}`}>
        <Pencil size={14} /> Edit
      </Button>
      <Button variant="secondary" size="sm" onClick={onPassword} className={cls} aria-label={`Set password for ${u.name}`}>
        <KeyRound size={14} /> Password
      </Button>
      {u.id !== meId && (
        <Button variant={u.active ? "danger" : "secondary"} size="sm" onClick={onToggle} disabled={pending} className={cls}>
          {u.active ? <><UserX size={14} /> Deactivate</> : <><UserCheck size={14} /> Reactivate</>}
        </Button>
      )}
    </div>
  );
}

function makePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join("");
}

function PasswordInput({ value, onChange, error }) {
  const [show, setShow] = useState(true);
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <Input name="password" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} error={error} autoComplete="new-password" className="pr-10 font-mono" required />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-800">
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      <Button type="button" variant="secondary" onClick={() => onChange(makePassword())} aria-label="Generate password">
        <Shuffle size={15} /> <span className="hidden sm:inline">Generate</span>
      </Button>
    </div>
  );
}

function UserForm({ user, isMe, onDone }) {
  const editing = Boolean(user);
  const [state, action, pending] = useFormAction(editing ? updateUser : createUser, null);
  const [pw, setPw] = useState(() => (editing ? "" : makePassword()));
  const [role, setRole] = useState(user?.role ?? "drafting");
  const fe = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) onDone(state.message);
  }, [state, onDone]);

  return (
    <form onSubmit={action} className="space-y-4">
      {editing && <input type="hidden" name="id" value={user.id} />}

      <Field label="Full name" name="name" error={fe.name}>
        <Input name="name" defaultValue={user?.name ?? ""} error={fe.name} autoComplete="off" required />
      </Field>

      <Field label="Email (used to sign in)" name="email" error={fe.email} hint={editing ? "Email can't be changed here" : undefined}>
        <Input name="email" type="email" defaultValue={user?.email ?? ""} error={fe.email} disabled={editing} autoComplete="off" required={!editing} />
      </Field>

      <Field label="Phone" name="phone" error={fe.phone} hint="Optional. Used later for WhatsApp.">
        <Input name="phone" type="tel" inputMode="tel" defaultValue={user?.phone ?? ""} error={fe.phone} placeholder="98765 43210" />
      </Field>

      <Field label="Role" name="role" error={fe.role} hint={ROLE_HELP[role]}>
        <Select name="role" value={role} onChange={(e) => setRole(e.target.value)} error={fe.role} disabled={isMe}>
          {ROLES.map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </Select>
        {/* disabled selects don't submit; keep the value */}
        {isMe && <input type="hidden" name="role" value={role} />}
      </Field>

      {!editing && (
        <Field label="Temporary password" name="password" error={fe.password} hint="Share it with them privately. They can sign in straight away.">
          <PasswordInput value={pw} onChange={setPw} error={fe.password} />
        </Field>
      )}

      {state?.error && <Alert>{state.error}</Alert>}

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : editing ? "Save changes" : "Create user"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} className="flex-1 sm:flex-none">
          Cancel
        </Button>
      </div>
    </form>
  );
}

function PasswordForm({ user, onDone }) {
  const [state, action, pending] = useFormAction(resetPassword, null);
  const [pw, setPw] = useState(() => makePassword());
  const fe = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) onDone(`${state.message} (${user.name})`);
  }, [state, onDone, user.name]);

  return (
    <form onSubmit={action} className="space-y-4">
      <input type="hidden" name="id" value={user.id} />
      <p className="text-sm text-slate-600">
        New password for <span className="font-medium text-slate-900">{user.name}</span> ({user.email}).
      </p>
      <Field label="New password" name="password" error={fe.password} hint="At least 8 characters">
        <PasswordInput value={pw} onChange={setPw} error={fe.password} />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : "Set password"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} className="flex-1 sm:flex-none">
          Cancel
        </Button>
      </div>
    </form>
  );
}
