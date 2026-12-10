"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useFormAction } from "@/lib/use-form-action";
import { setNewPassword } from "@/lib/actions/password";

export default function ResetForm() {
  const [state, onSubmit, pending] = useFormAction(setNewPassword);
  const [show, setShow] = useState(false);
  const err = (k) => state?.fieldErrors?.[k];

  if (state?.done) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm" role="status">
        <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={28} />
        <p className="font-medium">Password changed</p>
        <p className="mt-1 text-sm text-slate-600">Use the new password next time you sign in.</p>
        <Link href={state.home} className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Continue to LegalPro
        </Link>
      </div>
    );
  }

  const field = (name, label, autoComplete) => (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          required
          aria-invalid={Boolean(err(name))}
          aria-describedby={err(name) ? `${name}-error` : undefined}
          className={`w-full rounded-lg border py-2 pl-3 pr-10 text-sm outline-none focus:ring-2 ${err(name) ? "border-red-400 focus:ring-red-100" : "border-slate-300 focus:border-brand-600 focus:ring-brand-100"}`}
        />
        {name === "password" && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide passwords" : "Show passwords"}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800"
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {err(name) && <p id={`${name}-error`} className="mt-1 text-sm text-red-600">{err(name)}</p>}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" noValidate>
      {field("password", "New password", "new-password")}
      {field("confirm", "Type it again", "new-password")}
      <p className="text-xs text-slate-500">At least 8 characters.</p>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
