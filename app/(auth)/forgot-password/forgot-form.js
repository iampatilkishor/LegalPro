"use client";

import { MailCheck } from "lucide-react";
import { useFormAction } from "@/lib/use-form-action";
import { requestPasswordReset } from "@/lib/actions/password";

export default function ForgotForm() {
  const [state, onSubmit, pending] = useFormAction(requestPasswordReset);

  if (state?.sent) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm" role="status">
        <MailCheck className="mx-auto mb-3 text-emerald-600" size={28} />
        <p className="font-medium">Check your email</p>
        <p className="mt-1 text-sm text-slate-600">
          If <span className="font-medium">{state.email}</span> has a LegalPro account, a reset link is on its way. It works once and expires in an hour.
        </p>
        <p className="mt-3 text-xs text-slate-500">No email after a few minutes? Check spam, or ask your admin to reset it.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" noValidate>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Email</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state?.email ?? ""}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
      </label>

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
