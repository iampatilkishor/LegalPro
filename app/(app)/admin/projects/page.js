import PageHeader from "@/components/page-header";
import { Alert } from "@/components/ui";
import { requirePerm } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import ProjectsView from "./projects-view";

export const metadata = { title: "Projects · LegalPro" };

export default async function ProjectsPage() {
  await requirePerm("admin.access");
  const supabase = await createClient();

  const [{ data: projects, error }, { data: offices }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, builder_name, active, office:offices(name), contacts:project_contacts(count)")
      .order("active", { ascending: false })
      .order("name"),
    supabase.from("offices").select("id, name, active").eq("active", true).order("name"),
  ]);

  return (
    <>
      <PageHeader title="Projects" description="Builder projects you draft documents for" />
      {error ? (
        <Alert>Couldn't load projects: {error.message}</Alert>
      ) : (
        <ProjectsView
          projects={projects.map((p) => ({ ...p, contactCount: p.contacts?.[0]?.count ?? 0 }))}
          offices={offices ?? []}
        />
      )}
    </>
  );
}
