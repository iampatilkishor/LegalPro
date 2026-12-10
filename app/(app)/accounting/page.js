import Link from "next/link";
import { Search } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CASE_STATUS, flatLabel } from "@/lib/case-status";
import { formatDate, inr, todayIST } from "@/lib/dates";
import { integrations } from "@/lib/integrations";
import { loadLedgerOptions } from "./options";
import AddRecordButton from "./add-record-button";

export const metadata = { title: "Accounting · LegalPro" };

const PAGE_SIZE = 30;
const VIEWS = {
  "": "Open cases",
  due: "Balance due",
  settled: "Fully paid",
  cancelled: "Cancelled",
};

export default async function AccountingPage({ searchParams }) {
  await requirePerm("accounting.view");
  const sp = await searchParams;
  const filters = {
    q: (sp.q || "").trim().slice(0, 60),
    project: sp.project || "",
    view: VIEWS[sp.view] ? sp.view : "",
  };
  const page = Math.max(1, parseInt(sp.page, 10) || 1);
  const today = todayIST();
  const monthStart = today.slice(0, 8) + "01";

  const supabase = await createClient();
  let q = supabase
    .from("case_accounts")
    .select("draft_id, case_no, status, project_name, wing, flat_no, purchaser_names, total_due, received, balance, paid, expenses, last_txn_date, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.view === "cancelled") q = q.eq("status", "cancelled");
  else q = q.neq("status", "cancelled");
  if (filters.view === "due") q = q.gt("balance", 0);
  if (filters.view === "settled") q = q.lte("balance", 0);
  if (filters.project) q = q.eq("project_id", filters.project);
  if (filters.q) {
    const term = filters.q.replace(/[,()*%\\]/g, " ").trim();
    if (term) q = q.or(`case_no.ilike.*${term}*,flat_no.ilike.*${term}*,purchaser_names.ilike.*${term}*,project_name.ilike.*${term}*`);
  }

  const [{ data: rows, count, error }, { data: projects }, { data: open }, { data: month }, options] = await Promise.all([
    q,
    supabase.from("projects").select("id, name").eq("active", true).order("name"),
    // For the totals and the case picker in "Add record".
    supabase.from("case_accounts").select("draft_id, case_no, project_name, wing, flat_no, purchaser_names, balance").not("status", "in", "(cancelled,closed)").order("created_at", { ascending: false }),
    supabase.from("financial_transactions").select("txn_type, amount").gte("txn_date", monthStart),
    loadLedgerOptions(supabase),
  ]);

  const outstanding = (open ?? []).reduce((s, c) => s + Math.max(0, Number(c.balance)), 0);
  const dueCount = (open ?? []).filter((c) => Number(c.balance) > 0).length;
  const sum = (t) => (month ?? []).filter((m) => m.txn_type === t).reduce((s, m) => s + Number(m.amount), 0);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const hasFilters = Boolean(filters.q || filters.project || filters.view);
  const href = (n) => `?${new URLSearchParams(Object.entries({ ...filters, page: String(n) }).filter(([, v]) => v))}`;

  return (
    <>
      <PageHeader
        title="Accounting"
        description="What each case owes, what's been received, and every payment"
        actions={<AddRecordButton cases={open ?? []} heads={options.heads} modes={options.modes} today={today} filesEnabled={integrations.files} />}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Outstanding dues" value={inr(outstanding)} note={`${dueCount} open case${dueCount === 1 ? "" : "s"} with a balance`} />
        <Stat label="Received this month" value={inr(sum("received"))} />
        <Stat label="Paid to govt this month" value={inr(sum("paid"))} />
        <Stat label="Expenses this month" value={inr(sum("expense"))} />
      </div>

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input name="q" type="search" defaultValue={filters.q} placeholder="Case no., flat, purchaser or project" aria-label="Search cases" className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:contents">
          <select name="project" defaultValue={filters.project} aria-label="Project" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-48">
            <option value="">All projects</option>
            {(projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select name="view" defaultValue={filters.view} aria-label="Show" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-40">
            {Object.entries(VIEWS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50">Filter</button>
          {hasFilters && <Link href="/accounting" className="flex h-10 items-center rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100">Clear</Link>}
        </div>
      </form>

      {error ? (
        <Alert>Couldn't load cases: {error.message}</Alert>
      ) : rows.length === 0 ? (
        <EmptyState title={hasFilters ? "No cases match" : "No cases yet"}>{hasFilters ? "Try different filters." : "Cases appear here once Drafting creates them."}</EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {count} case{count === 1 ? "" : "s"}{totalPages > 1 && ` · page ${page} of ${totalPages}`}
          </p>

          {/* Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white lg:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Case</th>
                  <th className="px-4 py-3 font-medium">Project · Flat</th>
                  <th className="px-4 py-3 font-medium">Purchasers</th>
                  <th className="px-4 py-3 text-right font-medium">Total due</th>
                  <th className="px-4 py-3 text-right font-medium">Received</th>
                  <th className="px-4 py-3 text-right font-medium">Balance</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((c) => (
                  <tr key={c.draft_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/accounting/${c.draft_id}`} className="font-medium text-brand-700 hover:underline">{c.case_no}</Link>
                      <div className="text-xs text-slate-500">{c.last_txn_date ? `Last entry ${formatDate(c.last_txn_date)}` : "No entries yet"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{c.project_name}</div>
                      <div className="text-slate-500">Flat {flatLabel(c.wing, c.flat_no)}</div>
                    </td>
                    <td className="max-w-52 px-4 py-3"><span className="line-clamp-2">{c.purchaser_names || "—"}</span></td>
                    <td className="px-4 py-3 text-right tabular-nums">{inr(c.total_due)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{inr(c.received)}</td>
                    <td className="px-4 py-3 text-right"><Balance value={c.balance} total={c.total_due} /></td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone & tablet */}
          <ul className="space-y-3 lg:hidden">
            {rows.map((c) => (
              <li key={c.draft_id}>
                <Link href={`/accounting/${c.draft_id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 hover:bg-slate-50">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-brand-700">{c.case_no}</p>
                      <p className="text-sm text-slate-700">{c.project_name} · Flat {flatLabel(c.wing, c.flat_no)}</p>
                      <p className="truncate text-sm text-slate-500">{c.purchaser_names}</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-sm">
                    <div><dt className="text-xs text-slate-500">Total due</dt><dd className="tabular-nums">{inr(c.total_due)}</dd></div>
                    <div><dt className="text-xs text-slate-500">Received</dt><dd className="tabular-nums">{inr(c.received)}</dd></div>
                    <div><dt className="text-xs text-slate-500">Balance</dt><dd><Balance value={c.balance} total={c.total_due} /></dd></div>
                  </dl>
                </Link>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav className="mt-4 flex justify-between text-sm" aria-label="Pages">
              {page > 1 ? <Link href={href(page - 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">← Newer</Link> : <span />}
              {page < totalPages ? <Link href={href(page + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2">Older →</Link> : <span />}
            </nav>
          )}
        </>
      )}
    </>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-slate-500">{note}</p>}
    </div>
  );
}

function Balance({ value, total }) {
  const v = Number(value);
  if (Number(total) === 0 && v === 0) return <span className="text-slate-400">—</span>;
  if (v > 0) return <span className="font-medium tabular-nums text-red-700">{inr(v)}</span>;
  if (v < 0) return <span className="font-medium tabular-nums text-amber-700" title="Received more than the total due">{inr(-v)} extra</span>;
  return <span className="font-medium text-emerald-700">Paid</span>;
}

function StatusBadge({ status }) {
  const s = CASE_STATUS[status] ?? { label: status, tone: "slate" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
