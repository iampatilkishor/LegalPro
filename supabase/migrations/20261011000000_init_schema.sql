-- =====================================================================
-- legal_pro : initial schema
-- Supabase / Postgres 15+
--
-- Modules: Admin masters · Drafting · Accounting · Appointments ·
--          Registration (execution, completion, delivery, expenses) ·
--          Meetings · Payment reminders · Activity log
--
-- Files: stored in a Google Workspace Shared Drive (not Supabase
-- Storage). The DB keeps Drive IDs only; the Next.js server checks
-- permissions and streams files via the Drive API (service account).
--
-- Security model: every table has RLS. Role comes from the JWT claim
-- `user_role`, injected by public.custom_access_token_hook (enable it in
-- Dashboard → Authentication → Hooks → Custom Access Token).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. ENUMS
-- ---------------------------------------------------------------------
create type app_role as enum ('admin', 'drafting', 'accounts', 'registration');

-- Case status moves forward automatically as each role acts
-- (see trg_case_status triggers). Order matters: never moves backward.
create type draft_status as enum (
  'drafting',            -- Drafting: case created
  'draft_shared',        -- Drafting: draft sent to purchaser / builder
  'payment_pending',     -- Accounts: first payment entry recorded
  'appointment_booked',  -- Accounts: SRO appointment booked
  'executed',            -- Field: execution update marked Completed
  'registered',          -- Field: Registration Completion saved
  'delivered',           -- Field: documents handed over (final step)
  'closed',              -- Admin only
  'cancelled'            -- Admin only
);

create type head_category      as enum ('case_fee', 'expense');
create type txn_type           as enum ('received', 'paid', 'expense');
create type appointment_status as enum ('scheduled', 'completed', 'rescheduled', 'cancelled');
create type execution_status   as enum ('in_progress', 'pending_completion', 'completed');
create type registration_status as enum ('ready', 'scheduled', 'in_progress', 'completed');
create type delivery_mode      as enum ('physical', 'courier');
create type share_channel      as enum ('email', 'whatsapp');
create type recipient_type     as enum ('customer', 'builder');
create type share_type         as enum ('draft', 'appointment', 'registration_copy', 'payment_reminder', 'document_copy', 'other');
create type doc_request_status as enum ('pending_payment', 'paid', 'sent', 'failed', 'cancelled');
create type meeting_payment    as enum ('unpaid', 'partial', 'paid', 'waived');

-- ---------------------------------------------------------------------
-- 2. GENERIC HELPERS
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. ADMIN MASTERS
-- ---------------------------------------------------------------------
create table offices (                      -- SRO offices
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  code        text unique,
  address     text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table profiles (                     -- staff; 1:1 with auth.users
  id          uuid primary key references auth.users on delete cascade,
  name        text not null,
  email       text,
  phone       text,
  role        app_role not null,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table projects (                     -- builder / client projects
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  builder_name text,
  office_id   uuid references offices,      -- default SRO
  address     text,
  drive_folder_id text unique,              -- Drive: Projects/<name>/ (created on first upload)
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table project_contacts (             -- builder-side contacts
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects on delete cascade,
  name        text not null,
  email       text,
  whatsapp    text,
  is_primary  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on project_contacts (project_id);

create table agreement_types (              -- Fee Master: type of agreement
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,
  default_cost numeric(12,2) not null default 0,   -- fallback rate
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Per-project negotiated rates. Optional: if no row, default_cost is used.
create table project_agreement_rates (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects on delete cascade,
  agreement_type_id uuid not null references agreement_types,
  cost              numeric(12,2) not null,
  effective_from    date not null default current_date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (project_id, agreement_type_id, effective_from)
);

create table financial_heads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  code        text unique,                  -- system heads: agreement_cost, legal_fees, stamp_duty, registration_fee, dhc, certified_copy, document_copy
  category    head_category not null,
  default_amount numeric(12,2),              -- e.g. fixed fee for a document copy
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table payment_modes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Resolves agreement cost: project rate effective on date, else default.
create or replace function public.get_agreement_cost(
  p_project uuid, p_type uuid, p_on date default current_date)
returns numeric language sql stable as $$
  select coalesce(
    (select cost from project_agreement_rates
      where project_id = p_project and agreement_type_id = p_type
        and effective_from <= p_on
      order by effective_from desc limit 1),
    (select default_cost from agreement_types where id = p_type)
  )
$$;

-- ---------------------------------------------------------------------
-- 4. DRAFTING  (draft = one flat / one case)
-- ---------------------------------------------------------------------
create sequence case_no_seq;

create table drafts (
  id                uuid primary key default gen_random_uuid(),
  case_no           text not null unique
                    default 'C-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('case_no_seq')::text, 5, '0'),
  project_id        uuid not null references projects,
  wing              text,
  flat_no           text not null,
  agreement_type_id uuid not null references agreement_types,
  draft_by          uuid not null default auth.uid() references profiles,
  status            draft_status not null default 'drafting',
  -- Registration-side status; set automatically by appointments,
  -- execution updates and completion (see triggers).
  registration_status registration_status not null default 'ready',
  -- Drive: Projects/<project>/<case_no · wing-flat>/  (created on first upload)
  drive_folder_id   text unique,
  -- subfolder ids keyed by document_types.folder, e.g.
  -- {"drafts":"…","accounts":"…","registration":"…"}
  drive_subfolders  jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index on drafts (project_id);
create index on drafts (status);
-- Same flat can't be opened twice while live
create unique index drafts_one_live_per_flat
  on drafts (project_id, coalesce(wing, ''), flat_no)
  where status <> 'cancelled';

create table draft_purchasers (
  id          uuid primary key default gen_random_uuid(),
  draft_id    uuid not null references drafts on delete cascade,
  name        text not null,
  email       text,
  whatsapp    text,
  sort_order  int not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on draft_purchasers (draft_id);

-- Money fields. Separate table so Accounts can edit these without
-- being able to edit the draft itself.
create table draft_financials (
  draft_id          uuid primary key references drafts on delete cascade,
  agreement_cost    numeric(12,2) not null default 0,  -- copied from rate at creation; editable
  legal_fees        numeric(12,2) not null default 0,  -- separate charge, entered manually
  govt_value        numeric(14,2) not null default 0,
  stamp_duty        numeric(12,2) not null default 0,
  registration_fee  numeric(12,2) not null default 0,
  dhc               numeric(12,2) not null default 0,
  updated_by        uuid default auth.uid() references profiles,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Auto-create financials row with resolved agreement cost.
create or replace function public.init_draft_financials()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into draft_financials (draft_id, agreement_cost)
  values (new.id, coalesce(get_agreement_cost(new.project_id, new.agreement_type_id), 0))
  on conflict (draft_id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 5. ACCOUNTING
-- ---------------------------------------------------------------------
create table financial_transactions (
  id               uuid primary key default gen_random_uuid(),
  draft_id         uuid not null references drafts,
  txn_date         date not null default current_date,
  head_id          uuid not null references financial_heads,
  txn_type         txn_type not null,
  payment_mode_id  uuid references payment_modes,
  amount           numeric(12,2) not null check (amount <> 0),  -- negative = reversal
  reference_note   text,
  reverses_id      uuid references financial_transactions,       -- set on reversal entries
  created_by       uuid default auth.uid() references profiles,   -- null = automation (payment gateway)
  created_at       timestamptz not null default now()
  -- no updated_at: transactions are append-only; fix with a reversal
);
create index on financial_transactions (draft_id);
create index on financial_transactions (head_id);
create index on financial_transactions (txn_date);

-- ---------------------------------------------------------------------
-- 6. APPOINTMENTS
-- ---------------------------------------------------------------------
create table appointments (
  id                uuid primary key default gen_random_uuid(),
  draft_id          uuid not null references drafts,
  office_id         uuid not null references offices,
  scheduled_at      timestamptz not null,
  field_officer_id  uuid references profiles,
  notes             text,
  status            appointment_status not null default 'scheduled',
  rescheduled_from  uuid references appointments,
  created_by        uuid not null default auth.uid() references profiles,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index on appointments (draft_id);
create index on appointments (field_officer_id, scheduled_at);
create unique index appointments_one_active
  on appointments (draft_id) where status = 'scheduled';

-- ---------------------------------------------------------------------
-- 7. REGISTRATION
-- ---------------------------------------------------------------------
create table execution_updates (            -- SRO / execution log
  id                uuid primary key default gen_random_uuid(),
  draft_id          uuid not null references drafts,
  update_at         timestamptz not null default now(),
  update_text       text not null,
  execution_status  execution_status not null,
  entered_by        uuid not null default auth.uid() references profiles,
  created_at        timestamptz not null default now()
);
create index on execution_updates (draft_id, update_at desc);

create table registrations (                -- completion, one per case
  id                     uuid primary key default gen_random_uuid(),
  draft_id               uuid not null unique references drafts,
  completion_date        date not null,
  registration_ref       text not null,     -- SRO document number
  registered_by          text,              -- name at SRO (free text)
  completion_notes       text,
  entered_by             uuid not null default auth.uid() references profiles,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table deliveries (                   -- document handover
  id             uuid primary key default gen_random_uuid(),
  draft_id       uuid not null references drafts,
  delivered_by   uuid not null default auth.uid() references profiles,
  receiver_name  text not null,
  delivered_at   timestamptz not null,
  mode           delivery_mode not null,
  courier_name   text,
  tracking_no    text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on deliveries (draft_id);

-- ---------------------------------------------------------------------
-- 8. FILES & SHARING (shared by all modules)
-- ---------------------------------------------------------------------
-- Document types decide which case subfolder a file goes into.
-- Admin can add new types without a schema change.
create table document_types (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,          -- used in code: 'draft_file', 'dhc_challan', …
  label       text not null,
  folder      text not null check (folder in ('drafts', 'accounts', 'registration', 'other')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table attachments (
  id              uuid primary key default gen_random_uuid(),
  draft_id        uuid not null references drafts,
  transaction_id  uuid references financial_transactions,
  doc_type        text not null references document_types (code),
  version         int not null default 1,
  file_name       text not null,
  mime_type       text not null,
  size_bytes      bigint,
  drive_file_id   text not null unique,     -- original file in Shared Drive
  preview_file_id text unique,              -- PDF copy for in-app viewing (Word files)
  uploaded_by     uuid not null default auth.uid() references profiles,
  uploaded_at     timestamptz not null default now()
);
create index on attachments (draft_id, doc_type);
create index on attachments (transaction_id);

create table shares (
  id              uuid primary key default gen_random_uuid(),
  draft_id        uuid not null references drafts,
  share_type      share_type not null,
  channel         share_channel not null,
  recipient_type  recipient_type not null,
  sent_to         text not null,
  attachment_id   uuid references attachments,
  sent_by         uuid default auth.uid() references profiles,   -- null = automation
  sent_at         timestamptz not null default now()
);
create index on shares (draft_id, share_type);

-- ---------------------------------------------------------------------
-- 9. MEETINGS (walk-in consultations, not tied to a case)
-- ---------------------------------------------------------------------
create table meetings (
  id              uuid primary key default gen_random_uuid(),
  customer_name   text not null,
  customer_phone  text,
  customer_email  text,
  scheduled_at    timestamptz not null,
  purpose         text,
  reference       text,
  charges         numeric(12,2) not null default 0,
  payment_status  meeting_payment not null default 'unpaid',
  payment_mode_id uuid references payment_modes,
  created_by      uuid not null default auth.uid() references profiles,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on meetings (scheduled_at);

-- ---------------------------------------------------------------------
-- 9b. PAID DOCUMENT REQUESTS
-- Someone asks for a copy → pays online → webhook marks paid →
-- job sends the file automatically (signed URL) and logs the share.
-- ---------------------------------------------------------------------
create table document_requests (
  id                uuid primary key default gen_random_uuid(),
  draft_id          uuid not null references drafts,
  attachment_id     uuid not null references attachments,   -- the document being bought
  requester_name    text not null,
  requester_email   text,
  requester_whatsapp text,
  fee               numeric(12,2) not null,
  status            doc_request_status not null default 'pending_payment',
  gateway_order_id  text unique,                 -- e.g. Razorpay order id
  gateway_payment_id text unique,
  transaction_id    uuid references financial_transactions,  -- ledger entry once paid
  share_id          uuid references shares,                  -- delivery record once sent
  paid_at           timestamptz,
  sent_at           timestamptz,
  created_by        uuid default auth.uid() references profiles,  -- null = public request
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (requester_email is not null or requester_whatsapp is not null)
);
create index on document_requests (status);
create index on document_requests (draft_id);

-- ---------------------------------------------------------------------
-- 10. ACTIVITY LOG (every insert / update / delete)
-- ---------------------------------------------------------------------
create table activity_logs (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  changed_fields jsonb,                     -- UPDATE only: {"field": {"from": x, "to": y}}
  changed_by  uuid,                         -- null = system / automation
  changed_at  timestamptz not null default now()
);
create index on activity_logs (table_name, record_id);
create index on activity_logs (changed_by, changed_at desc);

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  rec  jsonb := to_jsonb(coalesce(new, old));
  diff jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into diff
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value
       and n.key not in ('updated_at');
    if diff is null then return new; end if;   -- nothing really changed; skip
  end if;

  insert into activity_logs (table_name, record_id, action, old_data, new_data, changed_fields, changed_by)
  values (
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'draft_id'),
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    diff,
    auth.uid()
  );
  return coalesce(new, old);
end $$;

-- The log is permanent: no edits or deletes, by anyone.
create or replace function public.block_log_change()
returns trigger language plpgsql as $$
begin
  raise exception 'Activity log entries cannot be changed or deleted.';
end $$;
create trigger trg_log_immutable before update or delete on activity_logs
  for each row execute function block_log_change();
create trigger trg_log_no_truncate before truncate on activity_logs
  for each statement execute function block_log_change();

-- ---------------------------------------------------------------------
-- 11. PAYMENT REMINDERS (automation log)
-- ---------------------------------------------------------------------
create table payment_reminders (
  id          uuid primary key default gen_random_uuid(),
  draft_id    uuid not null references drafts,
  amount_due  numeric(12,2) not null,
  channel     share_channel not null,
  sent_to     text not null,
  sent_at     timestamptz not null default now()
);
create index on payment_reminders (draft_id, sent_at desc);

-- ---------------------------------------------------------------------
-- 12. TRIGGERS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  -- updated_at
  foreach t in array array[
    'offices','profiles','projects','project_contacts','agreement_types',
    'project_agreement_rates','financial_heads','payment_modes','drafts',
    'draft_purchasers','draft_financials','appointments','registrations',
    'deliveries','meetings','document_requests','document_types']
  loop
    execute format('create trigger trg_updated_at before update on %I
                    for each row execute function set_updated_at()', t);
  end loop;

  -- activity log on every business table
  foreach t in array array[
    'offices','profiles','projects','project_contacts','agreement_types',
    'project_agreement_rates','financial_heads','payment_modes','drafts',
    'draft_purchasers','draft_financials','financial_transactions',
    'appointments','execution_updates','registrations','deliveries',
    'attachments','shares','meetings','payment_reminders','document_requests',
    'document_types']
  loop
    execute format('create trigger trg_activity after insert or update or delete on %I
                    for each row execute function log_activity()', t);
  end loop;
end $$;

create trigger trg_init_financials after insert on drafts
  for each row execute function init_draft_financials();

-- Keep "last edited by" accurate on money fields.
create or replace function public.set_updated_by()
returns trigger language plpgsql as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;
create trigger trg_updated_by before update on draft_financials
  for each row execute function set_updated_by();

-- Block edits/deletes on the ledger (append-only).
create or replace function public.block_ledger_change()
returns trigger language plpgsql as $$
begin
  raise exception 'Transactions cannot be changed. Add a reversal entry instead.';
end $$;
create trigger trg_ledger_immutable before update or delete on financial_transactions
  for each row execute function block_ledger_change();

-- Masters are never deleted once created; deactivate (active = false)
-- to hide them from dropdowns. Old records keep pointing at them.
create or replace function public.block_master_delete()
returns trigger language plpgsql as $$
begin
  raise exception '% records cannot be deleted. Set active = false instead.', tg_table_name;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'offices','profiles','projects','agreement_types',
    'financial_heads','payment_modes','document_types']
  loop
    execute format('create trigger trg_no_delete before delete on %I
                    for each row execute function block_master_delete()', t);
  end loop;
end $$;

-- System payment types (those with a code) can be renamed only:
-- code and category are fixed, and they can't be deactivated.
create or replace function public.protect_system_heads()
returns trigger language plpgsql as $$
begin
  if old.code is not null and (
       new.code is distinct from old.code
    or new.category <> old.category
    or not new.active) then
    raise exception 'System payment type "%" can only be renamed.', old.name;
  end if;
  if old.code is null and new.code is not null then
    raise exception 'System codes are assigned in migrations, not from the app.';
  end if;
  return new;
end $$;
create trigger trg_protect_system before update on financial_heads
  for each row execute function protect_system_heads();

-- Same for document types: code and folder drive file routing.
create or replace function public.protect_document_types()
returns trigger language plpgsql as $$
begin
  if new.code <> old.code or new.folder <> old.folder then
    raise exception 'Document type code and folder are fixed; only the label can change.';
  end if;
  return new;
end $$;
create trigger trg_protect_doc_types before update on document_types
  for each row execute function protect_document_types();

-- Registration status moves forward automatically:
--   appointment booked → scheduled · execution update → in_progress
--   completion saved   → completed
create or replace function public.bump_registration_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target registration_status := case tg_table_name
    when 'appointments'      then 'scheduled'
    when 'execution_updates' then 'in_progress'
    when 'registrations'     then 'completed' end;
begin
  -- Note: an execution update marked 'completed' still only moves the case
  -- to in_progress; the Registration Completion form confirms completion.
  update drafts set registration_status = target
   where id = new.draft_id and registration_status < target;
  return new;
end $$;

create trigger trg_reg_status after insert on appointments
  for each row when (new.status = 'scheduled') execute function bump_registration_status();
create trigger trg_reg_status after insert on execution_updates
  for each row execute function bump_registration_status();
create trigger trg_reg_status after insert on registrations
  for each row execute function bump_registration_status();

-- Case status: each role's action moves the case forward.
-- Target status is passed as the trigger argument. Never moves backward,
-- never touches closed / cancelled cases.
create or replace function public.bump_case_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target draft_status := tg_argv[0]::draft_status;
begin
  update drafts set status = target
   where id = new.draft_id
     and status < target
     and status not in ('closed', 'cancelled');
  return new;
end $$;

create trigger trg_case_status after insert on shares
  for each row when (new.share_type = 'draft')
  execute function bump_case_status('draft_shared');
create trigger trg_case_status after insert on financial_transactions
  for each row when (new.txn_type in ('received', 'paid'))
  execute function bump_case_status('payment_pending');
create trigger trg_case_status after insert on appointments
  for each row when (new.status = 'scheduled')
  execute function bump_case_status('appointment_booked');
create trigger trg_case_status after insert on execution_updates
  for each row when (new.execution_status = 'completed')
  execute function bump_case_status('executed');
create trigger trg_case_status after insert on registrations
  for each row execute function bump_case_status('registered');
create trigger trg_case_status after insert on deliveries
  for each row execute function bump_case_status('delivered');

-- Only admin may set closed / cancelled or move status by hand.
create or replace function public.guard_case_status()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status
     and pg_trigger_depth() = 1          -- direct edit, not one of the triggers above
     and auth.uid() is not null           -- not the service role / automation
     and public.auth_role() <> 'admin' then
    raise exception 'Case status changes automatically; only admin can set it by hand.';
  end if;
  return new;
end $$;
create trigger trg_guard_status before update on drafts
  for each row execute function guard_case_status();

-- ---------------------------------------------------------------------
-- 13. AUTH HELPERS
-- ---------------------------------------------------------------------
create or replace function public.auth_role()
returns text language sql stable as $$
  select coalesce(auth.jwt() ->> 'user_role', '')
$$;

create or replace function public.has_role(variadic roles text[])
returns boolean language sql stable as $$
  select public.auth_role() = any(roles)
$$;

-- Field officer is assigned to a case via any appointment on it.
create or replace function public.is_assigned(p_draft uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from appointments
    where draft_id = p_draft and field_officer_id = auth.uid()
  )
$$;

create or replace function public.can_view_draft(p_draft uuid)
returns boolean language sql stable as $$
  select public.has_role('admin', 'drafting', 'accounts')
      or (public.has_role('registration') and public.is_assigned(p_draft))
$$;

-- Supabase Custom Access Token Hook: adds user_role to the JWT.
-- Inactive users get no role → RLS denies everything.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable as $$
declare
  r app_role;
  claims jsonb := event -> 'claims';
begin
  select role into r from public.profiles
   where id = (event ->> 'user_id')::uuid and active;
  claims := jsonb_set(claims, '{user_role}', coalesce(to_jsonb(r::text), 'null'::jsonb));
  return jsonb_set(event, '{claims}', claims);
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;
grant select on public.profiles to supabase_auth_admin;

-- ---------------------------------------------------------------------
-- 14. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'offices','profiles','projects','project_contacts','agreement_types',
    'project_agreement_rates','financial_heads','payment_modes','drafts',
    'draft_purchasers','draft_financials','financial_transactions',
    'appointments','execution_updates','registrations','deliveries',
    'attachments','shares','meetings','activity_logs','payment_reminders',
    'document_requests','document_types']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;

  -- Masters: every active staff member reads (dropdowns); only admin writes.
  foreach t in array array[
    'offices','profiles','projects','project_contacts','agreement_types',
    'project_agreement_rates','financial_heads','payment_modes','document_types']
  loop
    execute format('create policy "staff read" on %I for select to authenticated
                    using (auth_role() <> '''')', t);
    execute format('create policy "admin write" on %I for all to authenticated
                    using (has_role(''admin'')) with check (has_role(''admin''))', t);
  end loop;
end $$;

-- Drafts ----------------------------------------------------------------
create policy "view" on drafts for select to authenticated
  using (can_view_draft(id));
create policy "create" on drafts for insert to authenticated
  with check (has_role('admin', 'drafting'));
-- accounts/registration may move status forward on cases they handle
create policy "update" on drafts for update to authenticated
  using (has_role('admin', 'drafting', 'accounts') or (has_role('registration') and is_assigned(id)));
create policy "delete" on drafts for delete to authenticated
  using (has_role('admin'));

create policy "view" on draft_purchasers for select to authenticated
  using (can_view_draft(draft_id));
create policy "write" on draft_purchasers for all to authenticated
  using (has_role('admin', 'drafting')) with check (has_role('admin', 'drafting'));

-- Financials: drafting + accounts; field officers never see amounts.
create policy "view" on draft_financials for select to authenticated
  using (has_role('admin', 'drafting', 'accounts'));
create policy "update" on draft_financials for update to authenticated
  using (has_role('admin', 'drafting', 'accounts'))
  with check (has_role('admin', 'drafting', 'accounts'));

-- Ledger ------------------------------------------------------------------
create policy "accounts view" on financial_transactions for select to authenticated
  using (has_role('admin', 'accounts'));
create policy "officer views own expenses" on financial_transactions for select to authenticated
  using (has_role('registration') and txn_type = 'expense' and created_by = auth.uid());
create policy "accounts add" on financial_transactions for insert to authenticated
  with check (has_role('admin', 'accounts'));
create policy "officer adds expense" on financial_transactions for insert to authenticated
  with check (has_role('registration') and txn_type = 'expense'
              and created_by = auth.uid() and is_assigned(draft_id));

-- Appointments ------------------------------------------------------------
create policy "view" on appointments for select to authenticated
  using (has_role('admin', 'accounts') or field_officer_id = auth.uid());
create policy "write" on appointments for all to authenticated
  using (has_role('admin', 'accounts')) with check (has_role('admin', 'accounts'));

-- Registration tables -----------------------------------------------------
create policy "view" on execution_updates for select to authenticated
  using (has_role('admin', 'accounts') or (has_role('registration') and is_assigned(draft_id)));
create policy "add" on execution_updates for insert to authenticated
  with check (has_role('admin') or (has_role('registration') and is_assigned(draft_id)));

create policy "view" on registrations for select to authenticated
  using (can_view_draft(draft_id));
create policy "write" on registrations for all to authenticated
  using (has_role('admin') or (has_role('registration') and is_assigned(draft_id)))
  with check (has_role('admin') or (has_role('registration') and is_assigned(draft_id)));

create policy "view" on deliveries for select to authenticated
  using (can_view_draft(draft_id));
create policy "write" on deliveries for all to authenticated
  using (has_role('admin') or (has_role('registration') and is_assigned(draft_id)))
  with check (has_role('admin') or (has_role('registration') and is_assigned(draft_id)));

-- Files & shares ------------------------------------------------------------
create policy "view" on attachments for select to authenticated
  using (can_view_draft(draft_id));
create policy "upload" on attachments for insert to authenticated
  with check (can_view_draft(draft_id) and uploaded_by = auth.uid());
create policy "admin delete" on attachments for delete to authenticated
  using (has_role('admin'));

create policy "view" on shares for select to authenticated
  using (can_view_draft(draft_id));
create policy "log" on shares for insert to authenticated
  with check (can_view_draft(draft_id) and sent_by = auth.uid());

-- Meetings ----------------------------------------------------------------
create policy "accounts" on meetings for all to authenticated
  using (has_role('admin', 'accounts')) with check (has_role('admin', 'accounts'));

-- Document requests: staff create/view; payment + sending done by
-- service role (webhook / edge function), which bypasses RLS.
create policy "view" on document_requests for select to authenticated
  using (has_role('admin', 'accounts'));
create policy "create" on document_requests for insert to authenticated
  with check (has_role('admin', 'accounts'));
create policy "cancel" on document_requests for update to authenticated
  using (has_role('admin', 'accounts')) with check (has_role('admin', 'accounts'));

-- Logs (written by triggers / service role only) ----------------------------
create policy "admin view" on activity_logs for select to authenticated
  using (has_role('admin'));
create policy "accounts view" on payment_reminders for select to authenticated
  using (has_role('admin', 'accounts'));

-- ---------------------------------------------------------------------
-- 15. VIEWS
-- ---------------------------------------------------------------------
-- Per-case money summary. security_invoker → caller's RLS applies,
-- so only admin/accounts get rows (ledger is accounts-only).
create view case_balances with (security_invoker = true) as
select
  d.id as draft_id,
  d.case_no,
  f.agreement_cost + f.legal_fees + f.stamp_duty + f.registration_fee + f.dhc as total_due,
  coalesce(sum(t.amount) filter (where t.txn_type = 'received'), 0) as received,
  f.agreement_cost + f.legal_fees + f.stamp_duty + f.registration_fee + f.dhc
    - coalesce(sum(t.amount) filter (where t.txn_type = 'received'), 0) as balance,
  coalesce(sum(t.amount) filter (where t.txn_type = 'expense'), 0)  as expenses
from drafts d
join draft_financials f on f.draft_id = d.id
left join financial_transactions t on t.draft_id = d.id
group by d.id, d.case_no, f.agreement_cost, f.legal_fees, f.stamp_duty, f.registration_fee, f.dhc;

-- Govt-fee payment status, safe to show field officers (no amounts).
-- Not security_invoker: filters access itself via can_view_draft().
create view case_payment_status as
with paid as (
  select t.draft_id, h.code, sum(t.amount) as amt
  from financial_transactions t
  join financial_heads h on h.id = t.head_id
  where t.txn_type = 'paid'
  group by t.draft_id, h.code
)
select
  d.id as draft_id,
  d.case_no,
  case when f.dhc = 0 then 'N/A'
       when coalesce(p_dhc.amt, 0) >= f.dhc then 'Paid'
       when coalesce(p_dhc.amt, 0) > 0 then 'Partial'
       else 'Pending' end as dhc_status,
  case when f.stamp_duty = 0 then 'N/A'
       when coalesce(p_sd.amt, 0) >= f.stamp_duty then 'Paid'
       when coalesce(p_sd.amt, 0) > 0 then 'Partial'
       else 'Pending' end as stamp_duty_status,
  case when coalesce(p_cc.amt, 0) > 0 then 'Paid' else 'Pending' end as certified_copy_status
from drafts d
join draft_financials f on f.draft_id = d.id
left join paid p_dhc on p_dhc.draft_id = d.id and p_dhc.code = 'dhc'
left join paid p_sd  on p_sd.draft_id  = d.id and p_sd.code  = 'stamp_duty'
left join paid p_cc  on p_cc.draft_id  = d.id and p_cc.code  = 'certified_copy'
where can_view_draft(d.id);

-- Cases due a reminder: balance > 0, case older than 7 days,
-- no reminder in the last 7 days. Read by the reminder job (service role).
create view reminders_due as
select b.draft_id, b.case_no, b.balance,
       p.name as purchaser, p.email, p.whatsapp
from case_balances b
join drafts d on d.id = b.draft_id
join draft_purchasers p on p.draft_id = d.id
where b.balance > 0
  and d.status not in ('cancelled', 'closed')
  and d.created_at < now() - interval '7 days'
  and not exists (
    select 1 from payment_reminders r
    where r.draft_id = d.id and r.sent_at > now() - interval '7 days');
revoke all on reminders_due from authenticated, anon;

-- ---------------------------------------------------------------------
-- 16. SEED: system financial heads
-- ---------------------------------------------------------------------
-- "Payment Type" dropdown
insert into financial_heads (name, code, category) values
  ('DHC',              'dhc',              'case_fee'),
  ('Stamp Duty',       'stamp_duty',       'case_fee'),
  ('Registration Fee', 'registration_fee', 'case_fee'),
  ('Certified Copy',   'certified_copy',   'case_fee'),
  ('Agreement Cost',   'agreement_cost',   'case_fee'),
  ('Legal Fees',       'legal_fees',       'case_fee'),
  ('Document Copy',    'document_copy',    'case_fee'),  -- paid document requests
  ('SRO',              null,               'expense'),
  ('Clerk',            null,               'expense'),
  ('Field Travel',     null,               'expense'),
  ('Other Expenses',   null,               'expense');

insert into payment_modes (name) values
  ('Cash'), ('Online'), ('Cheque');

insert into document_types (code, label, folder) values
  ('draft_file',             'Draft',                          'drafts'),
  ('dhc_challan',            'DHC Challan',                    'accounts'),
  ('stamp_duty_challan',     'Stamp Duty / Registration Proof', 'accounts'),
  ('certified_copy_challan', 'Certified Copy Challan',         'accounts'),
  ('payment_proof',          'Payment Proof',                  'accounts'),
  ('expense_proof',          'Expense Proof',                  'registration'),
  ('registered_document',    'Registered Document',            'registration'),
  ('other',                  'Other',                          'other');

-- ---------------------------------------------------------------------
-- 17. DRIVE FOLDER NOTES (implemented in Next.js server code)
-- ---------------------------------------------------------------------
-- Folder layout in the Shared Drive:
--   Projects/<project name>/<case_no · wing-flat>/{01 Drafts,02 Accounts,03 Registration,04 Other}
-- Created lazily on first upload. To avoid duplicate folders when two
-- uploads race, the server claims the slot atomically:
--   update drafts set drive_folder_id = $new_id
--    where id = $draft and drive_folder_id is null returning id;
-- 0 rows → another request won; trash the new folder and re-read the id.
-- Always address Drive by ID, never by name (names are not unique).
