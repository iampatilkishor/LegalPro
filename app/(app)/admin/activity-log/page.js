import Link from "next/link";
import PageHeader from "@/components/page-header";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ACTIONS, AREAS, changeLines, formatTime, recordLabel } from "@/lib/activity";

export const metadata = { title: "Activity Log · LegalPro" };

const PAGE_SIZE = 50;

// Dates in the filter are Indian dates; convert to UTC instants.
const istStart = (d) => new Date(`${d}T00:00:00+05:30`).toISOString();
const istEnd = (d) => new Date(`${d}T23:59:59.999+05:30`).toISOString();

export default async function ActivityLogPage({ searchParams }) {
  await requirePerm("admin.access");
  const sp = await searchParams;
  const filters = {
    user: sp.user || "",
    area: AREAS[sp.area] ? sp.area : "",
    action: ACTIONS[sp.action] ? sp.action : "",
    from: /^\d{4}-\d{2}-\d{2}$/.test(sp.from || "") ? sp.from : "",
    to: /^\d{4}-\d{2}-\d{2}$/.test(sp.to || "") ? sp.to : "",
  };
  const page = Math.max(1, parseInt(sp.page, 10) || 1);

  const supabase = await createClient();

  let q = supabase
    .from("activity_logs")
    .select("id, table_name, record_id, action, old_data, new_data, changed_fields, changed_by, changed_at", { count: "exact" })
    .order("changed_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.user === "system") q = q.is("changed_by", null);
  else if (filters.user) q = q.eq("changed_by", filters.user);
  if (filters.area) q = q.eq("table_name", filters.area);
  if (filters.action) q = q.eq("action", filters.action);
  if (filters.from) q = q.gte("changed_at", istStart(filters.from));
  if (filters.to) q = q.lte("changed_at", istEnd(filters.to));

  const [{ data: rows, count, error }, { data: people }] = await Promise.all([
    q,
    supabase.from("profiles").select("id, name").order("name"),
  ]);

  const nameOf = Object.fromEntries((people ?? []).map((p) => [p.id, p.name]));

  // Name the case / payment type behind case-related entries.
  const ids = (key) => [...new Set((rows ?? []).map((r) => (r.new_data ?? r.old_data)?.[key]).filter(Boolean))];
  const [draftIds, headIds] = [ids("draft_id"), ids("head_id")];
  const [{ data: caseRows }, { data: headRows }] = await Promise.all([
    draftIds.length ? supabase.from("drafts").select("id, case_no").in("id", draftIds) : { data: [] },
    headIds.length ? supabase.from("financial_heads").select("id, name").in("id", headIds) : { data: [] },
  ]);
  const lookups = {
    cases: Object.fromEntries((caseRows ?? []).map((c) => [c.id, c.case_no])),
    heads: Object.fromEntries((headRows ?? []).map((h) => [h.id, h.name])),
  };
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const hasFilters = Object.values(filters).some(Boolean);

  const pageHref = (n) => {
    const params = new URLSearchParams(Object.entries({ ...filters, page: String(n) }).filter(([, v]) => v));
    return `?${params}`;
  };

  return (
    <>
      <PageHeader title="Activity Log" description="Every add, change and delete, with who did it and when" />

      {/* Filters: a plain GET form, so filtered views can be bookmarked */}
      <form className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-6">
        <Filter label="Who" name="user" value={filters.user} className="col-span-2 md:col-span-1">
          <option value="">Everyone</option>
          <option value="system">System (automatic)</option>
          {(people ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Filter>
        <Filter label="Area" name="area" value={filters.area}>
          <option value="">All areas</option>
          {Object.entries(AREAS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Filter>
        <Filter label="Action" name="action" value={filters.action}>
          <option value="">All actions</option>
          {Object.entries(ACTIONS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </Filter>
        <DateFilter label="From" name="from" value={filters.from} />
        <DateFilter label="To" name="to" value={filters.to} />
        <div className="col-span-2 flex items-end gap-2 md:col-span-1">
          <button className="h-10 flex-1 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
            Apply
          </button>
          {hasFilters && (
            <Link href="?" className="flex h-10 items-center rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100">
              Clear
            </Link>
          )}
        </div>
      </form>

      {error ? (
        <Alert>Couldn't load the activity log: {error.message}</Alert>
      ) : rows.length === 0 ? (
        <EmptyState title={hasFilters ? "Nothing matches these filters" : "No activity yet"} />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {count} {count === 1 ? "entry" : "entries"}
            {totalPages > 1 && ` · page ${page} of ${totalPages}`}
          </p>

          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {rows.map((r) => {
              const a = ACTIONS[r.action] ?? { verb: r.action.toLowerCase(), label: r.action, tone: "slate" };
              const who = r.changed_by ? nameOf[r.changed_by] ?? "Unknown user" : "System";
              const lines = changeLines(r);
              return (
                <li key={r.id} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <p className="text-sm">
                      <span className="font-medium">{who}</span> {a.verb}{" "}
                      <span className="text-slate-500">{AREAS[r.table_name] ?? r.table_name}</span>
                      {recordLabel(r, lookups) && <> · <span className="font-medium">{recordLabel(r, lookups)}</span></>}
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={a.tone}>{a.label}</Badge>
                      <time dateTime={r.changed_at} className="whitespace-nowrap text-xs text-slate-500">
                        {formatTime(r.changed_at)}
                      </time>
                    </div>
                  </div>

                  {lines.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-sm text-slate-600">
                      {lines.map((l, i) => (
                        <li key={i} className="break-words">
                          <span className="text-slate-500">{l.field}:</span>{" "}
                          {"value" in l ? (
                            l.value
                          ) : (
                            <>
                              <span className="text-red-700 line-through decoration-red-300">{l.from}</span>
                              {" → "}
                              <span className="text-emerald-700">{l.to}</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">← Newer</Link>
              ) : <span />}
              {page < totalPages ? (
                <Link href={pageHref(page + 1)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">Older →</Link>
              ) : <span />}
            </nav>
          )}
        </>
      )}
    </>
  );
}

const fieldCls =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";

function Filter({ label, name, value, className = "", children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      <select name={name} defaultValue={value} className={fieldCls}>
        {children}
      </select>
    </label>
  );
}

function DateFilter({ label, name, value }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      <input type="date" name={name} defaultValue={value} className={fieldCls} />
    </label>
  );
}
