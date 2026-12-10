import PageHeader from "@/components/page-header";
import { Alert } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import FeeMastersView from "./fee-masters-view";

export const metadata = { title: "Fee Masters · LegalPro" };

const TABS = ["agreement-types", "payment-types", "payment-modes", "document-types"];

export default async function FeeMastersPage({ searchParams }) {
  await requirePerm("admin.access");
  const { tab } = await searchParams;
  const active = TABS.includes(tab) ? tab : TABS[0];

  const supabase = await createClient();
  const [agreements, heads, modes, docTypes] = await Promise.all([
    supabase.from("agreement_types").select("id, name, default_cost, active").order("name"),
    supabase.from("financial_heads").select("id, name, code, category, default_amount, active").order("name"),
    supabase.from("payment_modes").select("id, name, active").order("name"),
    supabase.from("document_types").select("id, code, label, folder, is_system, active").order("label"),
  ]);
  const error = [agreements, heads, modes, docTypes].find((r) => r.error)?.error;

  return (
    <>
      <PageHeader title="Fee Masters" description="Lists used across the app: agreement costs, payment types, payment modes, document types" />
      {error ? (
        <Alert>Couldn't load fee masters: {error.message}</Alert>
      ) : (
        <FeeMastersView
          tab={active}
          agreements={agreements.data}
          heads={heads.data}
          modes={modes.data}
          docTypes={docTypes.data}
        />
      )}
    </>
  );
}
