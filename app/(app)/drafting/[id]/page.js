import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, IndianRupee, Landmark, Mail, MessageCircle, Pencil } from "lucide-react";
import { Alert, Badge } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { can } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { CASE_STATUS, REGISTRATION_STATUS, flatLabel } from "@/lib/case-status";
import { formatDate, inr } from "@/lib/dates";
import { integrations } from "@/lib/integrations";
import { loadCase } from "../load-case";
import CaseFiles from "./case-files";
import CaseShare from "./case-share";
import CancelCaseButton from "./cancel-case-button";

export async function generateMetadata({ params }) {
  return { title: "Case · LegalPro" };
}

export default async function CasePage({ params, searchParams }) {
  const user = await requirePerm("drafting.view");
  const { id } = await params;
  const { saved } = await searchParams;
  const c = await loadCase(id);
  if (!c) notFound();

  const canEdit = can(user.role, "drafting.edit");
  const canAccounts = can(user.role, "accounting.view");
  const locked = ["closed", "cancelled"].includes(c.status);
  const supabase = await createClient();
  const [{ data: contacts }, { data: docTypes }] = await Promise.all([
    supabase.from("project_contacts").select("id, name, email, whatsapp, is_primary").eq("project_id", c.project_id).order("is_primary", { ascending: false }),
    supabase.from("document_types").select("code, label").eq("folder", "drafts").eq("active", true).order("label"),
  ]);

  const status = CASE_STATUS[c.status] ?? { label: c.status, tone: "slate" };
  const reg = REGISTRATION_STATUS[c.registration_status];
  const f = c.financials;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <Link href="/drafting" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft size={15} /> All cases
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold">{c.case_no}</h1>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {c.project?.name} · Flat {flatLabel(c.wing, c.flat_no)}
            </p>
          </div>
          {(canAccounts || (canEdit && !locked)) && (
            <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
              {canAccounts && (
                <Link href={`/accounting/${c.id}`} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  <IndianRupee size={15} /> Accounts
                </Link>
              )}
              {canEdit && !locked && (
                <>
                  <Link href={`/drafting/${c.id}/edit`} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    <Pencil size={15} /> Edit case
                  </Link>
                  <CancelCaseButton id={c.id} caseNo={c.case_no} />
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {saved === "created" && <Alert tone="green">Case {c.case_no} created.</Alert>}
      {saved === "updated" && <Alert tone="green">Changes saved.</Alert>}
      {c.status === "cancelled" && <Alert tone="amber">This case is cancelled. The flat can be used for a new case.</Alert>}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: details */}
        <div className="space-y-5 lg:col-span-2">
          <Section title="Property">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Item label="Project">{c.project?.name}{c.project?.builder_name && <span className="text-slate-500"> · {c.project.builder_name}</span>}</Item>
              <Item label="Wing / Flat">{flatLabel(c.wing, c.flat_no)}</Item>
              <Item label="Type of agreement">{c.agreement_type?.name}</Item>
              <Item label="Default SRO">
                {c.project?.office?.name ? <span className="inline-flex items-center gap-1"><Landmark size={13} /> {c.project.office.name}</span> : <span className="text-slate-400">Not set</span>}
              </Item>
            </dl>
          </Section>

          <Section title={`Purchasers (${c.purchasers.length})`}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {c.purchasers.map((p, i) => (
                <li key={p.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="font-medium">{p.name}{i === 0 && <span className="ml-2 text-xs font-normal text-slate-400">First purchaser</span>}</p>
                  <div className="mt-1 space-y-0.5 text-sm text-slate-600">
                    {p.email && <a href={`mailto:${p.email}`} className="flex items-center gap-1.5 break-all hover:underline"><Mail size={13} className="shrink-0" />{p.email}</a>}
                    {p.whatsapp && <a href={`https://wa.me/${p.whatsapp.replace(/^\+/, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:underline"><MessageCircle size={13} className="shrink-0" />{p.whatsapp}</a>}
                    {!p.email && !p.whatsapp && <span className="text-slate-400">No contact details</span>}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <CaseFiles caseId={c.id} docTypes={docTypes ?? []} enabled={integrations.files} canUpload={canEdit && !locked} />

          {canEdit && !locked && (
            <CaseShare
              caseNo={c.case_no}
              purchasers={c.purchasers}
              contacts={contacts ?? []}
              enabled={{ email: integrations.email && integrations.files, whatsapp: integrations.whatsapp && integrations.files }}
            />
          )}
        </div>

        {/* Right: fees + meta */}
        <div className="space-y-5">
          {f && (
            <Section title="Fees">
              <dl className="space-y-2 text-sm">
                <Row label="Agreement cost" value={inr(f.agreement_cost)} />
                <Row label="Govt value" value={inr(f.govt_value)} />
                <Row label="Stamp duty" value={inr(f.stamp_duty)} />
                <Row label="Registration fee" value={inr(f.registration_fee)} />
                <Row label="Legal fees" value={inr(f.legal_fees)} muted />
                <Row label="DHC" value={inr(f.dhc)} muted />
              </dl>
              <p className="mt-3 text-xs text-slate-500">Legal fees and DHC are entered by Accounts.</p>
            </Section>
          )}
          <Section title="Case info">
            <dl className="space-y-2 text-sm">
              <Row label="Drafted by" value={c.draft_by_profile?.name ?? "—"} />
              <Row label="Created" value={formatDate(c.created_at)} />
              <Row label="Registration" value={reg ? <Badge tone={reg.tone}>{reg.label}</Badge> : "—"} />
            </dl>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="mb-3 font-semibold">{title}</h2>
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

function Row({ label, value, muted }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`text-right ${muted ? "text-slate-500" : "font-medium"}`}>{value}</dd>
    </div>
  );
}
