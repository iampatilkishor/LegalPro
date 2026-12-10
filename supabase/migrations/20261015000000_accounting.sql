-- Accounting rules
--   1. Ledger entries are checked before they are saved:
--      - normal entries: amount above 0, a payment type that fits the
--        transaction type (Expense → expense heads; Received/Paid → case fees),
--        no future dates (India time)
--      - reversals: undo exactly one earlier entry, once, with a reason
--   2. A reversal doesn't move the case status forward.
--   3. Case money fields can't be negative, and are locked once a case is
--      cancelled or closed (admin can still fix them).
--   4. case_accounts view: one row per case with totals, for the
--      Accounting list.
-- Run once in the Supabase SQL editor.

-- 1) Check ledger entries ---------------------------------------------
create unique index if not exists financial_transactions_one_reversal
  on public.financial_transactions (reverses_id) where reverses_id is not null;

create or replace function public.check_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  orig public.financial_transactions%rowtype;
  cat  public.head_category;
  head_active boolean;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.txn_date > today then
    raise exception 'The date can''t be in the future.';
  end if;

  if new.reverses_id is null then
    if new.amount <= 0 then
      raise exception 'Amount must be more than 0.';
    end if;
    select h.category, h.active into cat, head_active
      from public.financial_heads h where h.id = new.head_id;
    if not found then
      raise exception 'Choose a payment type.';
    end if;
    if not head_active then
      raise exception 'This payment type is deactivated.';
    end if;
    if (new.txn_type = 'expense') <> (cat = 'expense') then
      raise exception 'This payment type doesn''t match the transaction type.';
    end if;
    return new;
  end if;

  -- Reversal of an earlier entry
  select * into orig from public.financial_transactions where id = new.reverses_id;
  if not found then
    raise exception 'The entry to reverse was not found.';
  end if;
  if orig.reverses_id is not null then
    raise exception 'A reversal can''t be reversed. Add a new entry instead.';
  end if;
  if coalesce(trim(new.reference_note), '') = '' then
    raise exception 'Give a reason for the reversal.';
  end if;
  new.draft_id        := orig.draft_id;
  new.head_id         := orig.head_id;
  new.txn_type        := orig.txn_type;
  new.payment_mode_id := orig.payment_mode_id;
  new.amount          := -orig.amount;
  return new;
end $$;

drop trigger if exists trg_check_txn on public.financial_transactions;
create trigger trg_check_txn before insert on public.financial_transactions
  for each row execute function public.check_transaction();

-- 2) Reversals don't move the case forward ------------------------------
drop trigger if exists trg_case_status on public.financial_transactions;
create trigger trg_case_status after insert on public.financial_transactions
  for each row when (new.txn_type in ('received', 'paid') and new.reverses_id is null)
  execute function public.bump_case_status('payment_pending');

-- 3) Case money fields ----------------------------------------------------
alter table public.draft_financials
  add constraint draft_financials_not_negative check (
    agreement_cost >= 0 and legal_fees >= 0 and govt_value >= 0
    and stamp_duty >= 0 and registration_fee >= 0 and dhc >= 0);

create or replace function public.lock_closed_financials()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.auth_role() <> 'admin'
     and exists (select 1 from public.drafts d
                  where d.id = new.draft_id and d.status in ('closed', 'cancelled')) then
    raise exception 'This case is closed or cancelled, so its amounts can''t be changed.';
  end if;
  return new;
end $$;

drop trigger if exists trg_lock_financials on public.draft_financials;
create trigger trg_lock_financials before update on public.draft_financials
  for each row execute function public.lock_closed_financials();

-- 4) One row per case for the Accounting list ----------------------------
-- security_invoker: the ledger is only visible to admin / accounts, so
-- other roles see zero totals (and can't open Accounting anyway).
create or replace view public.case_accounts with (security_invoker = true) as
select
  c.id as draft_id,
  c.case_no,
  c.status,
  c.project_id,
  c.project_name,
  c.wing,
  c.flat_no,
  c.purchaser_names,
  c.created_at,
  f.agreement_cost + f.legal_fees + f.stamp_duty + f.registration_fee + f.dhc as total_due,
  coalesce(t.received, 0) as received,
  f.agreement_cost + f.legal_fees + f.stamp_duty + f.registration_fee + f.dhc
    - coalesce(t.received, 0) as balance,
  coalesce(t.paid, 0) as paid,
  coalesce(t.expenses, 0) as expenses,
  t.last_txn_date
from public.case_list c
join public.draft_financials f on f.draft_id = c.id
left join (
  select draft_id,
         sum(amount) filter (where txn_type = 'received') as received,
         sum(amount) filter (where txn_type = 'paid')     as paid,
         sum(amount) filter (where txn_type = 'expense')  as expenses,
         max(txn_date) as last_txn_date
    from public.financial_transactions
   group by draft_id
) t on t.draft_id = c.id;

grant select on public.case_accounts to authenticated;

notify pgrst, 'reload schema';
