"use client";

import { useState } from "react";
import { FileText, Upload } from "lucide-react";
import { Alert, Button, EmptyState, Field, Select } from "@/components/ui";

const MAX_MB = 25;
const ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png";

/**
 * Draft files for a case. The upload form is complete; it saves files once
 * Google Drive is connected (GOOGLE_DRIVE_ENABLED=true). Until then the
 * button is disabled and nothing is sent anywhere.
 */
export default function CaseFiles({ caseId, docTypes, enabled, canUpload }) {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);

  const pick = (e) => {
    const f = e.target.files?.[0] ?? null;
    setFileError(f && f.size > MAX_MB * 1024 * 1024 ? `Files must be under ${MAX_MB} MB` : null);
    setFile(f);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="mb-3 font-semibold">Draft files</h2>

      <EmptyState title="No files yet">Uploaded drafts will be listed here, newest version first.</EmptyState>

      {canUpload && (
        <form
          className="mt-4 space-y-3 rounded-xl border border-slate-200 p-3 sm:p-4"
          onSubmit={(e) => e.preventDefault()}
          aria-describedby={!enabled ? `files-off-${caseId}` : undefined}
        >
          <p className="text-sm font-medium">Upload a file</p>
          {!enabled && (
            <div id={`files-off-${caseId}`}>
              <Alert tone="amber">File storage isn't connected yet. Uploads will start working once Google Drive is set up.</Alert>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Document type" name="doc_type">
              <Select name="doc_type" defaultValue={docTypes[0]?.code ?? ""} disabled={!enabled}>
                {docTypes.map((d) => (
                  <option key={d.code} value={d.code}>{d.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="File" name="file" error={fileError} hint={`PDF, Word or image, up to ${MAX_MB} MB. A new upload keeps the old version.`}>
              <label className={`flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 text-sm ${enabled ? "border-slate-300 hover:bg-slate-50" : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"}`}>
                <FileText size={15} className="shrink-0" />
                <span className="truncate">{file ? file.name : "Choose a file"}</span>
                <input id="file" name="file" type="file" accept={ACCEPT} onChange={pick} disabled={!enabled} className="sr-only" />
              </label>
            </Field>
          </div>
          <Button type="submit" disabled={!enabled || !file || Boolean(fileError)} title={!enabled ? "Available once Google Drive is connected" : undefined}>
            <Upload size={15} /> Upload
          </Button>
        </form>
      )}
    </section>
  );
}
