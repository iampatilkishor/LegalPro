# LegalPro – System & Database Reference

Last updated: 11 Oct 2026 · Live version (with diagram): https://claude.ai/code/artifact/cf042b5b-0bd4-4c01-9546-b51de7026da6

## Overview

LegalPro is an internal web app that tracks every property document case from drafting to registration and handover, for a team of 4 staff. One case = one flat in a builder's project. Each team sees only its own pages, and the database enforces that.

| Layer | Choice | Why |
| --- | --- | --- |
| App | Next.js (App Router), one app, no separate backend | Server actions and API routes cover all backend needs at this size |
| Database + login | Supabase (Postgres, Auth, Row Level Security), Mumbai region | Relational data, money totals and permissions enforced in the database |
| Files | Client's Google Workspace Shared Drive | Already paid for; files stay private and are shown inside the app |
| Email | Gmail API from the office Workspace account | Sends from the office address |
| WhatsApp | Meta WhatsApp Cloud API, connected directly | No provider subscription; pay Meta per message only |
| Hosting | Production: Google Cloud Run, Mumbai (asia-south1). Development: Vercel Hobby | Cloud Run is free at this usage and allowed for business; Vercel Hobby is non-commercial only |

Running cost: ₹0 plus WhatsApp per-message charges (utility messages, roughly ₹0.12–0.15 each; check Meta's current India rate card). Upgrade Supabase (Pro $25/month) only if the database outgrows the free plan.

## Roles and access

There are 4 roles. Access is enforced by Postgres Row Level Security, so even a bug in the app cannot show one team another team's data. A deactivated user gets no role and sees nothing.

| Area | Admin | Drafting | Accounts | Registration (field officer) |
| --- | --- | --- | --- | --- |
| Dashboard, Users, Projects, SRO Offices, Fee Masters | Full | — | — | — |
| Drafting page | Full | Create and edit | View, and edit money fields | Assigned cases only, no amounts |
| Accounting (ledger, financial details) | Full | — | Full | — |
| Appointments | Full | — | Create and edit | Own appointments only |
| Registration (execution, completion, handover) | Full | — | View | Assigned cases only |
| Field expenses | Full | — | View | Add own expenses |
| Meetings (walk-in consultations) | Full | — | Full | — |
| Activity log | View | — | — | — |

A field officer is "assigned" to a case when Accounts books an appointment with them as the officer. They see the fee status of their cases (Paid / Pending) but never the amounts.

## Case lifecycle

Nobody sets a case's status by hand. Database triggers move it forward when each role records its action, and staff edits to status are refused; only admin can set Closed or Cancelled. Status never moves backward.

| Case status | Moved there when | By | Registration status |
| --- | --- | --- | --- |
| Drafting | Creates the case | Drafting | Ready |
| Draft Shared | Shares the draft | Drafting | Ready |
| Payment Pending | Records the first payment | Accounts | Ready |
| Appointment Booked | Books the SRO appointment | Accounts | Scheduled |
| Executed | Marks execution Completed | Field officer | In Progress (from first execution update) |
| Registered | Saves Registration Completion | Field officer | Completed |
| Delivered (final) | Records document handover | Field officer | Completed |

Registration status becomes Completed only when the Registration Completion form is saved, not when an execution update says Completed.

## Data model

Everything hangs off one central record: **drafts**, where one draft = one flat = one case, with a readable case number like C-2026-00001. All tables live in one migration file, `supabase/migrations/20261011000000_init_schema.sql`.

| Module | Table | Holds |
| --- | --- | --- |
| Admin masters | offices | SRO offices |
| Admin masters | profiles | Staff: name, contact, role, active (1:1 with Supabase login) |
| Admin masters | projects | Builder projects / clients, default SRO, Drive folder |
| Admin masters | project_contacts | Builder contacts per project (email, WhatsApp) |
| Admin masters | agreement_types | Types of agreement with a default cost |
| Admin masters | project_agreement_rates | Optional per-project cost per agreement type, with effective-from date |
| Admin masters | financial_heads | Payment types (fees and expense heads) |
| Admin masters | payment_modes | Cash, Online, Cheque |
| Admin masters | document_types | Kinds of uploaded file and which Drive subfolder each goes to |
| Drafting | drafts | The case: project, wing, flat, agreement type, drafted by, case status, registration status |
| Drafting | draft_purchasers | One or more purchasers per case (name, email, WhatsApp) |
| Drafting | draft_financials | Agreement cost, legal fees, govt value, stamp duty, registration fee, DHC |
| Accounting | financial_transactions | Ledger: received / paid / expense entries per case |
| Appointments | appointments | SRO, date and time, field officer, notes, status |
| Registration | execution_updates | SRO / execution progress log |
| Registration | registrations | Completion: date, SRO reference, registered by, notes |
| Registration | deliveries | Document handover: who, to whom, when, physical or courier |
| Shared | attachments | Every uploaded file: Drive file ID, PDF preview ID, type, uploader |
| Shared | shares | Every email / WhatsApp send: what, to whom, by whom |
| Meetings | meetings | Walk-in consultations: customer, time, purpose, charges, payment status |
| Paid documents | document_requests | Requests to buy a document copy, payment and delivery tracking |
| Automation | payment_reminders | Log of reminders sent for unpaid dues |
| Audit | activity_logs | Every create, edit and delete across the app |

**Calculated views** (never stored, so they can't go out of sync):

- **case_balances**: total due, received, balance and expenses per case
- **case_payment_status**: DHC, Stamp Duty and Certified Copy shown as Paid / Partial / Pending, with no amounts, safe for field officers
- **reminders_due**: cases with a balance, older than 7 days, not reminded in the last 7 days

Total due = Agreement Cost + Legal Fees + Stamp Duty + Registration Fee + DHC.

## Business rules and safeguards

Every rule below is enforced inside the database, not just the app, so no screen or bug can get around it.

- **Ledger is append-only.** Transactions can't be edited or deleted. A mistake is fixed by adding a reversal entry.
- **Masters are never deleted.** SRO offices, users, projects, agreement types, payment types, payment modes and document types can only be renamed or deactivated. Deactivated items disappear from dropdowns; old cases still show them.
- **System payment types are locked.** DHC, Stamp Duty, Registration Fee, Certified Copy, Agreement Cost, Legal Fees and Document Copy can only be renamed. Payment-status logic depends on them.
- **Document types are locked** to their Drive subfolder; only the label can change.
- **Agreement cost** fills in from the project's rate on the case's creation date, else the agreement type's default. It is copied onto the case, so later rate changes don't alter old cases.
- **Legal Fees** is a separate charge from Agreement Cost, entered by hand.
- **One live case per flat** in a project. A cancelled case frees the flat.
- **One active appointment per case.** Rescheduling keeps the history.
- **Proof uploads are optional** for every transaction.
- **Case status can't be set by hand** except by admin (see Case lifecycle).

**Dropdown values**

| List | Values | Who can change it |
| --- | --- | --- |
| Payment Type: fees | DHC, Stamp Duty, Registration Fee, Certified Copy, Agreement Cost, Legal Fees, Document Copy | Admin can rename only |
| Payment Type: expenses | SRO, Clerk, Field Travel, Other Expenses | Admin can add, rename, deactivate |
| Transaction Type | Received, Paid, Expense | Fixed in code |
| Payment Mode | Cash, Online, Cheque | Admin can add, rename, deactivate |
| Execution Status | In Progress, Pending Completion, Completed | Fixed in code |
| Case Registration Status | Ready, Scheduled, In Progress, Completed | Fixed in code, set automatically |

## Files on Google Drive

All files live in a private Shared Drive in the client's Workspace. The database stores only Drive IDs, never public links, and users open files inside the app.

**Folder layout**, created automatically by the app on a case's first upload:

```
Shared Drive: LegalPro
└── Projects/
    └── <Project name>/
        └── <Case no · wing-flat>/
            ├── 01 Drafts/
            ├── 02 Accounts/
            ├── 03 Registration/
            └── 04 Other/
```

**Upload:** the server opens a resumable upload session with Drive and the browser sends the file straight to Drive. This avoids the hosting request-size limit for large scans. Word drafts also get a PDF copy so they can be previewed.

**View:** clicking a file opens a viewer inside the app. The server checks the user's role against the case, then streams the file from Drive. Drive's own preview is not embedded, because it would bypass the app's role checks.

**Rules:** the app always follows stored IDs, never folder names, so renaming a folder in Drive breaks nothing. Two simultaneous uploads can't create duplicate folders; the first one claims the case.

| Document type | Subfolder |
| --- | --- |
| Draft | 01 Drafts |
| DHC Challan | 02 Accounts |
| Stamp Duty / Registration Proof | 02 Accounts |
| Certified Copy Challan | 02 Accounts |
| Payment Proof | 02 Accounts |
| Expense Proof | 03 Registration |
| Registered Document | 03 Registration |
| Other | 04 Other |

## Activity log

Every create, edit and delete on every business table is recorded automatically by the database. Reads are not logged.

| Recorded | Example |
| --- | --- |
| Who | Priya (Accounts) |
| When | Exact timestamp |
| Where | Table and record, e.g. draft_financials for case C-2026-00001 |
| Action | Insert, Update or Delete |
| What changed | stamp_duty 3,00,000 → 2,80,000 · dhc 0 → 1,000 |
| Full before / after | Complete row as it was and as it became |

- Saves that change nothing are not logged.
- Log entries can't be edited, deleted or wiped by anyone, including at the database level.
- Only admin can view the log.
- Automated actions (payment webhook, reminders, Drive folder creation) show as **System**. User actions always run as the logged-in user so their name is recorded.

## Setup guide

The whole schema is one file, run once on a fresh Supabase project. Never edit it after it has run; later changes go in new, small migration files.

**1. Create the Supabase project** in the Mumbai (ap-south-1) region.

**2. Run the migration**, either way:

- SQL Editor → New query → paste the entire `20261011000000_init_schema.sql` → Run.
- Or with the CLI (recommended once building starts):

```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

**3. Turn on the role hook.** Dashboard → Authentication → Hooks → Custom Access Token → select `public.custom_access_token_hook` → enable. Without it, no user gets a role and everyone sees nothing.

**4. Create the first admin.** Authentication → Users → Add user, copy the user ID, then run:

```sql
insert into profiles (id, name, email, role)
values ('<user-id>', 'Your Name', 'you@example.com', 'admin');
```

Admin adds everyone else from the app.

**5. Google Drive (Workspace admin, once):**

1. Create a Shared Drive named LegalPro.
2. In Google Cloud, create a project, enable the Drive API and Gmail API, and create a service account with a JSON key.
3. Add the service account's email to the Shared Drive as Content Manager.
4. Turn off sharing outside the organisation for that Shared Drive.
5. Store the key and the Shared Drive ID as server-only environment variables, never in the browser.

**6. Backups.** The Supabase free plan has no automatic backups. Set up a nightly `pg_dump` (e.g. a scheduled GitHub Action) that saves the dump to Google Drive.

**Security notes:** never expose the Supabase `service_role` key or the Drive key to the browser. Running the migration twice fails with "already exists" errors, which is expected.

## Open items

The database is complete and tested on Postgres 16; these decisions are deferred to when each feature is built.

- [ ] WhatsApp setup: Meta Business account, a dedicated phone number, approved message templates
- [ ] Paid document requests: staff-entered or a public request page, and which payment gateway (e.g. Razorpay)
- [ ] Dashboard: which figures admin wants on it
- [ ] Confirm the Supabase run: the schema was tested on plain Postgres 16, so report any error from the Supabase SQL Editor

Not needed: importing existing data.
