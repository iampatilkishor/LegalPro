"use client";

import { useEffect } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { useFormAction } from "@/lib/use-form-action";
import { saveProject } from "./actions";

/** Add or edit a project's details. offices = active SRO offices (+ the current one). */
export default function ProjectForm({ project = {}, offices, onDone }) {
  const [state, onSubmit, pending] = useFormAction(saveProject);
  const fe = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) onDone(state);
  }, [state, onDone]);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={project.id ?? ""} />

      <Field label="Project name" name="name" error={fe.name}>
        <Input name="name" defaultValue={project.name ?? ""} error={fe.name} placeholder="e.g. Green Park Residency" required />
      </Field>

      <Field label="Builder / developer" name="builder_name" error={fe.builder_name} hint="Optional">
        <Input name="builder_name" defaultValue={project.builder_name ?? ""} error={fe.builder_name} placeholder="e.g. Kumar Builders" />
      </Field>

      <Field label="Default SRO office" name="office_id" error={fe.office_id} hint="Pre-selected on this project's appointments; can be changed per case.">
        <Select name="office_id" defaultValue={project.office_id ?? ""} error={fe.office_id}>
          <option value="">Not set</option>
          {offices.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}{o.active ? "" : " (deactivated)"}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Site address" name="address" error={fe.address} hint="Optional">
        <textarea
          id="address"
          name="address"
          rows={3}
          defaultValue={project.address ?? ""}
          className={`w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${fe.address ? "border-red-400" : "border-slate-300"}`}
        />
      </Field>

      {state?.error && <Alert>{state.error}</Alert>}

      <div className="flex gap-2 pt-2">
        <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
          {pending ? "Saving…" : project.id ? "Save changes" : "Add project"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone()} className="flex-1 sm:flex-none">
          Cancel
        </Button>
      </div>
    </form>
  );
}
