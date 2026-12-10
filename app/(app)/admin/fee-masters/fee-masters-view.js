"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import MasterList from "@/components/master-list";
import { Field, Input, Select } from "@/components/ui";
import { saveAgreementType, saveDocumentType, saveFinancialHead, savePaymentMode, setMasterActive } from "./actions";

const TAB_LABELS = {
  "agreement-types": "Agreement Types",
  "payment-types": "Payment Types",
  "payment-modes": "Payment Modes",
  "document-types": "Document Types",
};

const FOLDER_LABELS = { drafts: "01 Drafts", accounts: "02 Accounts", registration: "03 Registration", other: "04 Other" };

const inr = (n) => {
  if (n === null || n === undefined) return "—";
  const v = Number(n);
  const d = Number.isInteger(v) ? 0 : 2;
  return `₹${v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};

const toggleFor = (table) => (id, active) => setMasterActive(table, id, active);

export default function FeeMastersView({ tab, agreements, heads, modes, docTypes }) {
  const router = useRouter();

  return (
    <div className="space-y-5">
      {/* Tabs: dropdown on phones, tab bar on larger screens */}
      <div className="sm:hidden">
        <Select name="tab" value={tab} onChange={(e) => router.push(`?tab=${e.target.value}`)} aria-label="Choose list">
          {Object.entries(TAB_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
      </div>
      <nav className="hidden gap-1 border-b border-slate-200 sm:flex" aria-label="Fee master lists">
        {Object.entries(TAB_LABELS).map(([k, v]) => (
          <Link
            key={k}
            href={`?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-brand-600 font-medium text-brand-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {v}
          </Link>
        ))}
      </nav>

      {tab === "agreement-types" && (
        <MasterList
          key={tab}
          items={agreements}
          noun="agreement type"
          searchKeys={["name"]}
          emptyText="Add the agreement types you draft, e.g. Sale Agreement."
          columns={[
            { key: "name", label: "Agreement type" },
            { key: "default_cost", label: "Default cost", render: (i) => inr(i.default_cost) },
          ]}
          saveAction={saveAgreementType}
          onToggle={toggleFor("agreement_types")}
          renderForm={({ item, fieldErrors: fe }) => (
            <>
              <Field label="Name" name="name" error={fe.name}>
                <Input name="name" defaultValue={item.name ?? ""} error={fe.name} placeholder="e.g. Sale Agreement" required />
              </Field>
              <Field label="Default cost (₹)" name="default_cost" error={fe.default_cost} hint="Fills in on new cases. A project's own rate overrides it. Existing cases don't change.">
                <Input name="default_cost" inputMode="decimal" defaultValue={item.default_cost ?? ""} error={fe.default_cost} placeholder="5000" />
              </Field>
            </>
          )}
        />
      )}

      {tab === "payment-types" && (
        <MasterList
          key={tab}
          items={[...heads].sort((a, b) => (a.category === b.category ? a.name.localeCompare(b.name) : a.category === "case_fee" ? -1 : 1))}
          noun="payment type"
          addLabel="Add expense type"
          searchKeys={["name"]}
          columns={[
            { key: "name", label: "Payment type" },
            { key: "category", label: "Group", render: (i) => (i.category === "case_fee" ? "Case fee" : "Expense") },
            { key: "default_amount", label: "Default amount", render: (i) => inr(i.default_amount) },
          ]}
          isLocked={(i) => (i.code ? "This is a built-in case fee. The app's payment status uses it, so it can be renamed but not removed." : null)}
          saveAction={saveFinancialHead}
          onToggle={toggleFor("financial_heads")}
          renderForm={({ item, fieldErrors: fe }) => (
            <>
              {!item.id && <input type="hidden" name="category" value="expense" />}
              <Field label="Name" name="name" error={fe.name} hint={!item.id ? "New types are expense types, e.g. Notary or Photocopy." : undefined}>
                <Input name="name" defaultValue={item.name ?? ""} error={fe.name} required />
              </Field>
              <Field label="Default amount (₹)" name="default_amount" error={fe.default_amount} hint="Optional. Pre-fills the amount on forms.">
                <Input name="default_amount" inputMode="decimal" defaultValue={item.default_amount ?? ""} error={fe.default_amount} />
              </Field>
            </>
          )}
        />
      )}

      {tab === "payment-modes" && (
        <MasterList
          key={tab}
          items={modes}
          noun="payment mode"
          searchKeys={["name"]}
          columns={[{ key: "name", label: "Payment mode" }]}
          saveAction={savePaymentMode}
          onToggle={toggleFor("payment_modes")}
          renderForm={({ item, fieldErrors: fe }) => (
            <Field label="Name" name="name" error={fe.name}>
              <Input name="name" defaultValue={item.name ?? ""} error={fe.name} placeholder="e.g. UPI" required />
            </Field>
          )}
        />
      )}

      {tab === "document-types" && (
        <MasterList
          key={tab}
          items={docTypes}
          noun="document type"
          searchKeys={["label"]}
          columns={[
            { key: "label", label: "Document type" },
            { key: "folder", label: "Drive folder", render: (i) => FOLDER_LABELS[i.folder] ?? i.folder },
          ]}
          isLocked={(i) => (i.is_system ? "This is a built-in document type used by upload screens. It can be renamed but not removed." : null)}
          saveAction={saveDocumentType}
          onToggle={toggleFor("document_types")}
          renderForm={({ item, fieldErrors: fe }) => (
            <>
              <Field label="Name" name="label" error={fe.label}>
                <Input name="label" defaultValue={item.label ?? ""} error={fe.label} placeholder="e.g. Index II" required />
              </Field>
              <Field label="Google Drive folder" name="folder" error={fe.folder} hint={item.id ? "Can't be changed: files are already filed there." : "Where uploads of this type are saved in each case."}>
                <Select name="folder" defaultValue={item.folder ?? ""} error={fe.folder} disabled={Boolean(item.id)} required={!item.id}>
                  <option value="" disabled>Choose a folder</option>
                  {Object.entries(FOLDER_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        />
      )}
    </div>
  );
}
