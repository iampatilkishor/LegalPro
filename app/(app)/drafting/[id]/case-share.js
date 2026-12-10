"use client";

import { useMemo, useState } from "react";
import { Mail, MessageCircle, Send } from "lucide-react";
import { Alert, Button, Field, Select } from "@/components/ui";

/**
 * Share the draft with purchasers and builder contacts.
 * The form is complete; sending is switched on once email / WhatsApp and
 * Google Drive are connected. Until then the Send button is disabled.
 */
export default function CaseShare({ caseNo, purchasers, contacts, enabled }) {
  const [channel, setChannel] = useState("email");
  const field = channel === "email" ? "email" : "whatsapp";

  const people = useMemo(
    () => [
      ...purchasers.map((p) => ({ key: `p-${p.id}`, name: p.name, group: "Purchaser", email: p.email, whatsapp: p.whatsapp })),
      ...contacts.map((c) => ({ key: `c-${c.id}`, name: c.name, group: c.is_primary ? "Builder · main" : "Builder", email: c.email, whatsapp: c.whatsapp })),
    ],
    [purchasers, contacts]
  );

  // Default: everyone who can be reached on the chosen channel.
  const [picked, setPicked] = useState(() => new Set(people.map((p) => p.key)));
  const reachable = people.filter((p) => p[field]);
  const selected = reachable.filter((p) => picked.has(p.key));
  const on = enabled[channel];

  const toggle = (k) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="font-semibold">Share draft</h2>
      <p className="mt-0.5 text-sm text-slate-500">Send the latest draft to purchasers and the builder. Each send is recorded on the case.</p>

      <form className="mt-4 space-y-4" onSubmit={(e) => e.preventDefault()}>
        {!on && (
          <Alert tone="amber">
            {channel === "email" ? "Email" : "WhatsApp"} sending isn't connected yet. This form will work once{" "}
            {channel === "email" ? "Gmail" : "WhatsApp"} and Google Drive are set up.
          </Alert>
        )}

        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">Send by</legend>
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            {[
              ["email", "Email", Mail],
              ["whatsapp", "WhatsApp", MessageCircle],
            ].map(([v, label, Icon]) => (
              <label key={v} className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm ${channel === v ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}>
                <input type="radio" name="channel" value={v} checked={channel === v} onChange={() => setChannel(v)} className="sr-only" />
                <Icon size={15} /> {label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1 text-sm font-medium text-slate-700">Send to</legend>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {people.map((p) => {
              const address = p[field];
              return (
                <li key={p.key}>
                  <label className={`flex items-center gap-3 px-3 py-2.5 ${address ? "cursor-pointer" : "opacity-50"}`}>
                    <input type="checkbox" checked={Boolean(address) && picked.has(p.key)} onChange={() => toggle(p.key)} disabled={!address} className="h-4 w-4 rounded border-slate-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{p.name} <span className="font-normal text-slate-500">· {p.group}</span></span>
                      <span className="block truncate text-xs text-slate-500">{address || `No ${channel === "email" ? "email" : "WhatsApp number"}`}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <Field label="File to send" name="file_id">
          <Select name="file_id" disabled>
            <option>No draft uploaded yet</option>
          </Select>
        </Field>

        <Field label="Message" name="message">
          <textarea
            id="message"
            name="message"
            rows={4}
            defaultValue={`Dear Sir/Madam,\n\nPlease find attached the draft for case ${caseNo}. Kindly review and share any corrections.\n\nRegards`}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </Field>

        <Button type="submit" disabled={!on || selected.length === 0} title={!on ? "Available once sending is connected" : undefined}>
          <Send size={15} /> Send to {selected.length} {selected.length === 1 ? "person" : "people"}
        </Button>
      </form>
    </section>
  );
}
