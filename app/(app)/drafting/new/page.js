import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PageHeader from "@/components/page-header";
import { requirePerm } from "@/lib/auth/session";
import CaseForm from "../case-form";
import { loadCaseFormOptions } from "../form-options";

export const metadata = { title: "New case · LegalPro" };

export default async function NewCasePage() {
  const user = await requirePerm("drafting.edit");
  const options = await loadCaseFormOptions();

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/drafting" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft size={15} /> All cases
      </Link>
      <PageHeader title="New case" description="A case number is given when you save." />
      <CaseForm options={options} draftByName={user.name} cancelHref="/drafting" />
    </div>
  );
}
