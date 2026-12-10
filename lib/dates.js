// Date helpers. The office is in India, so "today" means today in IST,
// not in the server's timezone (Cloud Run / Vercel servers run in UTC).

export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); // YYYY-MM-DD
}

/** "2026-10-12" → "12 Oct 2026" */
export function formatDate(isoDate) {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}

/** ₹ with Indian digit grouping; paise only when there are any. */
export function inr(n) {
  if (n === null || n === undefined || n === "") return "—";
  const v = Number(n);
  const digits = Number.isInteger(v) ? 0 : 2;
  return `₹${v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
