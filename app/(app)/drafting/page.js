import Link from "next/link";
import { Plus, Search } from "lucide-react";
import PageHeader from "@/components/page-header";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { CASE_STATUS, flatLabel } from "@/lib/case-status";
import { formatDate } from "@/lib/dates";

export const metadata = { title: "Drafting · LegalPro" };

const PAGE_SIZE = 30;

export default async function DraftingPage({ searchParams }) {
  const user = await requirePerm("drafting.view");
  const canEdit = can(user.role, "drafting.edit");
  const sp = await searchParams;
  const filters = {
    q: (sp.q || "").trim().slice(0, 60),
    project: sp.project || "",
    status: CASE_STATUS[sp.status] ? sp.status : "",
  };
  const page = Math.max(1, parseInt(sp.page, 10) || 1);

  const supabase = await createClient();
  let q = supabase
    .from("case_list")
    .select("id, case_no, project_name, wing, flat_no, agreement_type_name, status, draft_by_name, created_at, purchaser_names, purchaser_count", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.project) q = q.eq("project_id", filters.project);
  if (filters.status) q = q.eq("status", filters.status);
  else q = q.neq("status", "cancelled"); // hide cancelled unless asked for
  if (filters.q) {
    // Strip characters that have meaning in the filter syntax.
    const term = filters.q.replace(/[,()*%\\]/g, " ").trim();
    if (term) q = q.or(`case_no.ilike.*${term}*,flat_no.ilike.*${term}*,purchaser_names.ilike.*${term}*,project_name.ilike.*${term}*`);
  }

  const [{ data: cases, count, error }, { data: projects }] = await Promise.all([
    q,
    supabase.from("projects").select("id, name").eq("active", true).order("name"),
  ]);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const hasFilters = Boolean(filters.q || filters.project || filters.status);
  const href = (n) => `?${new URLSearchParams(Object.entries({ ...filters, page: String(n) }).filter(([, v]) => v))}`;

  return (
    <>
      <PageHeader
        title="Drafting"
        description="One case per flat: purchasers, agreement and fees"
        actions={
          canEdit && (
            <Link href="/drafting/new" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
              <Plus size={16} /> New case
            </Link>
          )
        }
      />

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder="Case no., flat, purchaser or project"
            aria-label="Search cases"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:contents">
          <select name="project" defaultValue={filters.project} aria-label="Project" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-48">
            <option value="">All projects</option>
            {(projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select name="status" defaultValue={filters.status} aria-label="Status" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-44">
            <option value="">Open cases</option>
            {Object.entries(CASE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium hover:bg-slate-50">Filter</button>
          {hasFilters && (
            <Link href="/drafting" className="flex h-10 items-center rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100">Clear</Link>
          )}
        </div>
      </form>

      {error ? (
        <Alert>Couldn't load cases: {error.message}</Alert>
      ) : cases.length === 0 ? (
        <EmptyState title={hasFilters ? "No cases match" : "No cases yet"}>
          {hasFilters ? "Try different filters." : canEdit ? "Start with New case." : "Cases appear here once Drafting creates them."}
        </EmptyState>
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
                  <th className="px-4 py-3 font-medium">Agreement</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Drafted by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/drafting/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.case_no}</Link>
                      <div className="text-xs text-slate-500">{formatDate(c.created_at)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{c.project_name}</div>
                      <div className="text-slate-500">Flat {flatLabel(c.wing, c.flat_no)}</div>
                    </td>
                    <td className="max-w-56 px-4 py-3"><span className="line-clamp-2">{c.purchaser_names || "—"}</span></td>
                    <td className="px-4 py-3">{c.agreement_type_name}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3 text-slate-600">{c.draft_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone & tablet */}
          <ul className="space-y-3 lg:hidden">
            {cases.map((c) => (
              <li key={c.id}>
                <Link href={`/drafting/${c.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 hover:bg-slate-50">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-brand-700">{c.case_no}</p>
                      <p className="text-sm text-slate-700">{c.project_name} · Flat {flatLabel(c.wing, c.flat_no)}</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-2 truncate text-sm text-slate-600">{c.purchaser_names}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.agreement_type_name} · {c.draft_by_name} · {formatDate(c.created_at)}
                  </p>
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

function StatusBadge({ status }) {
  const s = CASE_STATUS[status] ?? { label: status, tone: "slate" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
