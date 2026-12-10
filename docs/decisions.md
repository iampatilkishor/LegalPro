# legal_pro – decisions (11 Oct 2026)

## Stack
- Next.js (App Router), single app, no separate backend
- Supabase (Free plan to start): Postgres + Auth + RLS. Upgrade to Pro when needed.
- Files: client's Google Workspace Shared Drive via service account. DB stores Drive IDs only; files are streamed through the app after a permission check.
- Email: Gmail API (Workspace).
- WhatsApp: Meta WhatsApp Cloud API directly (no provider subscription); pay per utility message only. After email; high priority.
- Hosting: Vercel Hobby for development/testing only; production on Google Cloud Run, Mumbai (asia-south1), free tier. Budget alert on the billing account. Large uploads go browser → Drive directly.
- Budget: client wants minimal cost. Running cost = ₹0 + WhatsApp per-message charges. Supabase/hosting upgrades only if a real need appears.
- Nightly pg_dump backup to Google Drive (free plan has no backups).

## UI rules
- Every page and feature must be responsive: phone (from 360 px), tablet and desktop. Field officers use phones at the SRO.
- Tables become stacked cards on phones; forms are single-column on phones; tap targets at least 40 px; no horizontal page scroll.
- Plain JavaScript (no TypeScript).

## Roles
- Admin: everything, masters, activity log
- Drafting: drafting page
- Accounts: drafting (view) + accounting, appointments, meetings
- Registration (field officer): only cases assigned to them via appointments; sees fee status, never amounts

## Data rules
- Draft = one flat = one case; multiple purchasers per case
- Agreement cost: per-project rate, falls back to agreement type default
- Legal Fees and Agreement Cost are separate charges
- Ledger is append-only; mistakes fixed with reversal entries
- Proof uploads optional for all transactions
- Masters are never deleted, only deactivated. System payment types can only be renamed.
- Activity log records every insert/update/delete with who, when and field-level changes; log is immutable

## Case status (automatic, forward-only)
drafting → draft_shared (Drafting shares draft) → payment_pending (Accounts records payment) → appointment_booked (Accounts books SRO) → executed (Field marks execution Completed) → registered (Field saves completion) → delivered (Field records handover). closed / cancelled: admin only.

## Registration status (automatic)
ready → scheduled (appointment) → in_progress (first execution update) → completed (Registration Completion form)

## Deferred
- Paid document requests: who requests (staff vs public page) and payment gateway
- Existing data import: not needed
- Auto-generated draft (idea, 15 Oct 2026): after Drafting enters case data, the system fills a template per agreement type, shows a preview, then generates the draft PDF; the drafter picks/accepts it and it is saved as the case's Draft file. Until then drafters upload the draft file manually.
- Purchaser photos: not stored in the database or Drive. The drafter picks a photo per purchaser when generating the draft; it goes straight into the template. Picking a new photo replaces it in the next generated draft. The generated PDF (saved as the Draft file) is the only copy.
