import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import PageHeader from "@/components/page-header";
import { requirePerm } from "@/lib/auth/session";
import CaseForm from "../../case-form";
import { loadCaseFormOptions } from "../../form-options";
import { loadCase } from "../../load-case";

export const metadata = { title: "Edit case · LegalPro" };

export default async function EditCasePage({ params }) {
  await requirePerm("drafting.edit");
  const { id } = await params;
  const c = await loadCase(id);
  if (!c) notFound();
  if (["closed", "cancelled"].includes(c.status)) redirect(`/drafting/${id}`);

  const options = await loadCaseFormOptions({ keepProjectId: c.project_id, keepTypeId: c.agreement_type_id });
  const f = c.financials ?? {};

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/drafting/${id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft size={15} /> Back to {c.case_no}
      </Link>
      <PageHeader title={`Edit ${c.case_no}`} />
      <CaseForm
        initial={{
          id: c.id,
          project_id: c.project_id,
          wing: c.wing ?? "",
          flat_no: c.flat_no,
          agreement_type_id: c.agreement_type_id,
          agreement_cost: Number(f.agreement_cost ?? 0),
          govt_value: f.govt_value ? String(Number(f.govt_value)) : "",
          stamp_duty: f.stamp_duty ? String(Number(f.stamp_duty)) : "",
          registration_fee: f.registration_fee ? String(Number(f.registration_fee)) : "",
          purchasers: c.purchasers,
        }}
        options={options}
        draftByName={c.draft_by_profile?.name ?? "—"}
        cancelHref={`/drafting/${id}`}
      />
    </div>
  );
}
