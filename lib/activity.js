// Turns raw activity_logs rows into readable text.

/** table name → area shown to people */
export const AREAS = {
  profiles: "Users",
  offices: "SRO Offices",
  projects: "Projects",
  project_contacts: "Project contacts",
  project_agreement_rates: "Project rates",
  agreement_types: "Agreement types",
  financial_heads: "Payment types",
  payment_modes: "Payment modes",
  document_types: "Document types",
  drafts: "Cases",
  draft_purchasers: "Purchasers",
  draft_financials: "Case financials",
  financial_transactions: "Transactions",
  appointments: "Appointments",
  execution_updates: "Execution updates",
  registrations: "Registrations",
  deliveries: "Deliveries",
  attachments: "Files",
  shares: "Shares",
  meetings: "Meetings",
  payment_reminders: "Payment reminders",
  document_requests: "Document requests",
};

export const ACTIONS = {
  INSERT: { verb: "added", label: "Added", tone: "green" },
  UPDATE: { verb: "changed", label: "Changed", tone: "blue" },
  DELETE: { verb: "deleted", label: "Deleted", tone: "red" },
  PASSWORD_RESET: { verb: "set a new password for", label: "Password reset", tone: "amber" },
};

// Fields that are noise for people reading the log.
const HIDDEN = new Set(["id", "created_at", "updated_at", "updated_by", "created_by", "drive_folder_id", "drive_subfolders", "drive_file_id", "preview_file_id"]);

const FIELD_LABELS = {
  name: "Name", email: "Email", phone: "Phone", role: "Role", active: "Active",
  case_no: "Case no.", flat_no: "Flat", wing: "Wing", status: "Status",
  registration_status: "Registration status", agreement_cost: "Agreement cost",
  legal_fees: "Legal fees", govt_value: "Govt value", stamp_duty: "Stamp duty",
  registration_fee: "Registration fee", dhc: "DHC", amount: "Amount",
  txn_type: "Transaction type", head_id: "Payment type", payment_mode_id: "Payment mode", reverses_id: "Reverses", txn_date: "Date", reference_note: "Reference / note",
  scheduled_at: "Date & time", notes: "Notes", default_cost: "Default cost",
  cost: "Cost", effective_from: "Effective from", label: "Label", code: "Code",
  address: "Address", builder_name: "Builder", whatsapp: "WhatsApp",
  district: "District", maps_url: "Maps link", office_id: "SRO office",
  category: "Group", folder: "Drive folder", default_amount: "Default amount", is_system: "Built-in",
  is_primary: "Main contact", agreement_type_id: "Agreement type", project_id: "Project",
};

export function fieldLabel(key) {
  return FIELD_LABELS[key] ?? key.replace(/_id$/, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function formatValue(v) {
  if (v === null || v === undefined || v === "") return "empty";
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  // ISO timestamps → local time
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return formatTime(s);
  return s;
}

/** A short name for the record that changed. */
export function recordLabel(row, lookups = {}) {
  const d = row.new_data ?? row.old_data ?? {};
  const caseNo = d.draft_id ? lookups.cases?.[d.draft_id] : null;
  if (d.txn_type && d.amount !== undefined) {
    const amt = Number(d.amount);
    const money = `${amt < 0 ? "−" : ""}₹${Math.abs(amt).toLocaleString("en-IN")}`;
    const head = lookups.heads?.[d.head_id];
    return [`${money} ${d.txn_type}${d.reverses_id ? " (reversal)" : ""}`, head, caseNo].filter(Boolean).join(" · ");
  }
  if (caseNo && !d.case_no) {
    const own = d.name ?? d.label;
    return own ? `${own} · ${caseNo}` : caseNo;
  }
  if (d.cost !== undefined && d.effective_from) return `₹${Number(d.cost).toLocaleString("en-IN")} from ${d.effective_from}`;
  return d.name ?? d.case_no ?? d.label ?? d.email ?? d.customer_name ?? d.receiver_name ?? (row.record_id ? `#${String(row.record_id).slice(0, 8)}` : "");
}

/** [{field, from, to}] for updates; key values for adds/deletes. */
export function changeLines(row) {
  if (row.action === "UPDATE" && row.changed_fields) {
    return Object.entries(row.changed_fields)
      .filter(([k]) => !HIDDEN.has(k))
      .map(([k, v]) => ({ field: fieldLabel(k), from: formatValue(v.from), to: formatValue(v.to) }));
  }
  const data = row.action === "DELETE" ? row.old_data : row.new_data;
  if (!data || row.action === "PASSWORD_RESET") return [];
  return Object.entries(data)
    .filter(([k, v]) => !HIDDEN.has(k) && !k.endsWith("_id") && v !== null && v !== "")
    .slice(0, 8)
    .map(([k, v]) => ({ field: fieldLabel(k), value: formatValue(v) }));
}

export function formatTime(iso) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date(iso));
}
