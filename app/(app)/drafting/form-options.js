import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";

/**
 * Dropdown data for the case form: active projects and agreement types,
 * plus each project's current rate per type so the form can show the
 * agreement cost before saving. (The database decides the real cost.)
 * keepIds lets an edit show its current project/type even if deactivated.
 */
export async function loadCaseFormOptions({ keepProjectId, keepTypeId } = {}) {
  const supabase = await createClient();
  const today = todayIST();
  const [{ data: projects }, { data: types }, { data: rates }] = await Promise.all([
    supabase.from("projects").select("id, name, builder_name, active").order("name"),
    supabase.from("agreement_types").select("id, name, default_cost, active").order("name"),
    supabase.from("project_agreement_rates").select("project_id, agreement_type_id, cost, effective_from").lte("effective_from", today).order("effective_from", { ascending: false }),
  ]);

  // first row per project+type is the current one (sorted newest first)
  const projectRates = {};
  for (const r of rates ?? []) {
    const key = `${r.project_id}:${r.agreement_type_id}`;
    if (!(key in projectRates)) projectRates[key] = Number(r.cost);
  }

  return {
    projects: (projects ?? []).filter((p) => p.active || p.id === keepProjectId),
    types: (types ?? []).filter((t) => t.active || t.id === keepTypeId),
    projectRates,
  };
}
