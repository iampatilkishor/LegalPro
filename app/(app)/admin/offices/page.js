import PageHeader from "@/components/page-header";
import { Alert } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import OfficesView from "./offices-view";

export const metadata = { title: "SRO Offices · LegalPro" };

export default async function OfficesPage() {
  await requirePerm("admin.access");
  const supabase = await createClient();

  const [{ data: offices, error }, { data: projects }] = await Promise.all([
    supabase
      .from("offices")
      .select("id, name, code, district, address, maps_url, active")
      .order("active", { ascending: false })
      .order("name"),
    supabase.from("projects").select("office_id").eq("active", true),
  ]);

  // How many active projects use each office as their default SRO.
  const projectCount = {};
  for (const p of projects ?? []) if (p.office_id) projectCount[p.office_id] = (projectCount[p.office_id] ?? 0) + 1;

  return (
    <>
      <PageHeader title="SRO Offices" description="Sub-Registrar offices where documents are registered" />
      {error ? (
        <Alert>Couldn't load offices: {error.message}</Alert>
      ) : (
        <OfficesView offices={offices} projectCount={projectCount} />
      )}
    </>
  );
}
