import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import ProjectDetailView from "./project-detail-view";

export async function generateMetadata({ params }) {
  return { title: "Project · LegalPro" };
}

export default async function ProjectPage({ params, searchParams }) {
  await requirePerm("admin.access");
  const { id } = await params;
  const { new: isNew } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: project }, { data: offices }, { data: contacts }, { data: types }, { data: rates }] = await Promise.all([
    supabase.from("projects").select("id, name, builder_name, office_id, address, active, office:offices(name, maps_url)").eq("id", id).maybeSingle(),
    supabase.from("offices").select("id, name, active").order("name"),
    supabase.from("project_contacts").select("id, name, email, whatsapp, is_primary").eq("project_id", id).order("is_primary", { ascending: false }).order("name"),
    supabase.from("agreement_types").select("id, name, default_cost, active").order("name"),
    supabase.from("project_agreement_rates").select("id, agreement_type_id, cost, effective_from").eq("project_id", id).order("effective_from", { ascending: false }),
  ]);
  if (!project) notFound();

  const today = todayIST();

  // Per agreement type: the rate in force today, rates starting later, and past ones.
  const rateRows = (types ?? [])
    .map((t) => {
      const mine = (rates ?? []).filter((r) => r.agreement_type_id === t.id);
      const current = mine.find((r) => r.effective_from <= today) ?? null;
      return {
        type: t,
        current,
        upcoming: mine.filter((r) => r.effective_from > today).reverse(),
        history: mine.filter((r) => r.effective_from <= today && r.id !== current?.id),
      };
    })
    // hide deactivated types unless this project has rates for them
    .filter((row) => row.type.active || row.current || row.upcoming.length || row.history.length);

  return (
    <ProjectDetailView
      project={project}
      offices={(offices ?? []).filter((o) => o.active || o.id === project.office_id)}
      contacts={contacts ?? []}
      rateRows={rateRows}
      activeTypes={(types ?? []).filter((t) => t.active)}
      today={today}
      isNew={Boolean(isNew)}
    />
  );
}
