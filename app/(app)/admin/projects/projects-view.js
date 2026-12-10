"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { ChevronRight, Landmark, Plus, Search, Users } from "lucide-react";
import Sheet from "@/components/sheet";
import { Badge, Button, EmptyState, Input } from "@/components/ui";
import ProjectForm from "./project-form";

export default function ProjectsView({ projects, offices }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [adding, setAdding] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter(
      (p) =>
        (showInactive || p.active) &&
        (!q || [p.name, p.builder_name, p.office?.name].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [projects, query, showInactive]);
  const inactiveCount = projects.filter((p) => !p.active).length;

  // After creating, go straight to the project to add contacts and rates.
  const done = useCallback(
    (res) => {
      setAdding(false);
      if (res?.created) router.push(`/admin/projects/${res.id}?new=1`);
    },
    [router]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input name="search" type="search" placeholder="Search project, builder or SRO" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" aria-label="Search projects" />
        </div>
        <Button onClick={() => setAdding(true)} className="shrink-0">
          <Plus size={16} /> Add project
        </Button>
      </div>

      {inactiveCount > 0 && (
        <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          Show deactivated ({inactiveCount})
        </label>
      )}

      {visible.length === 0 ? (
        <EmptyState title={projects.length ? "No projects match" : "No projects yet"}>
          {projects.length ? "Try a different search." : "Add the builder projects you work with."}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {visible.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/projects/${p.id}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5 ${p.active ? "" : "bg-slate-50/60 text-slate-500"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-slate-900">{p.name}</span>
                    {!p.active && <Badge tone="red">Deactivated</Badge>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-500">
                    {p.builder_name && <span>{p.builder_name}</span>}
                    <span className="inline-flex items-center gap-1">
                      <Landmark size={13} /> {p.office?.name ?? "No default SRO"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users size={13} /> {p.contactCount} contact{p.contactCount === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add project">
        {adding && <ProjectForm offices={offices} onDone={done} />}
      </Sheet>
    </div>
  );
}
