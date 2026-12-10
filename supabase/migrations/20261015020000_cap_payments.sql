-- Payments can't go over the case's amounts.
--   1. A "Paid" entry for stamp duty, registration fee, DHC (or agreement
--      cost / legal fees) can't take the total paid for that type above the
--      amount set in the case's financial details.
--   2. The amount in financial details can't be lowered below what has
--      already been paid for it. Reverse the extra payment first.
-- Payment types without an amount on the case (Certified copy, anything
-- added in Fee Masters) have no limit.
-- Run once in the Supabase SQL editor.

-- Money as text for messages: 210000.00 → ₹210000, 10.50 → ₹10.50
create or replace function public.rupees(n numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || case when n = trunc(n) then trunc(n)::text else to_char(n, 'FM999999999990.00') end
$$;

create or replace function public.check_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  orig public.financial_transactions%rowtype;
  cat  public.head_category;
  code text;
  head_name text;
  head_active boolean;
  fin  jsonb;
  allowed numeric;
  already numeric;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.txn_date > today then
    raise exception 'The date can''t be in the future.';
  end if;

  if new.reverses_id is null then
    if new.amount <= 0 then
      raise exception 'Amount must be more than 0.';
    end if;
    select h.category, h.code, h.name, h.active into cat, code, head_name, head_active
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

    -- Paid can't go over the amount set on the case.
    if new.txn_type = 'paid'
       and code in ('agreement_cost', 'legal_fees', 'stamp_duty', 'registration_fee', 'dhc') then
      -- Lock the case's amounts so two payments at once can't both slip through.
      select to_jsonb(f) into fin
        from public.draft_financials f where f.draft_id = new.draft_id for update;
      allowed := coalesce((fin ->> code)::numeric, 0);
      select coalesce(sum(t.amount), 0) into already
        from public.financial_transactions t
       where t.draft_id = new.draft_id and t.head_id = new.head_id and t.txn_type = 'paid';
      if allowed = 0 then
        raise exception '% for this case is ₹0. Set it in Financial details first.', head_name;
      end if;
      if already + new.amount > allowed then
        raise exception '% paid can''t be more than %. Already paid %, so up to % can be added.',
          head_name, public.rupees(allowed), public.rupees(already), public.rupees(greatest(allowed - already, 0));
      end if;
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

-- Amounts can't drop below what's already been paid.
-- security definer: Drafting can't read the ledger but its edits must
-- still be checked against it.
create or replace function public.check_financials_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  new_amt numeric;
begin
  for r in
    select h.code, h.name, sum(t.amount) as paid
      from public.financial_transactions t
      join public.financial_heads h on h.id = t.head_id
     where t.draft_id = new.draft_id and t.txn_type = 'paid'
       and h.code in ('agreement_cost', 'legal_fees', 'stamp_duty', 'registration_fee', 'dhc')
     group by h.code, h.name
  loop
    new_amt := (to_jsonb(new) ->> r.code)::numeric;
    if r.paid > new_amt then
      raise exception '% can''t be less than % because that much is already paid. Reverse the extra payment first.',
        r.name, public.rupees(r.paid);
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_financials_paid on public.draft_financials;
create trigger trg_financials_paid before update on public.draft_financials
  for each row execute function public.check_financials_paid();

notify pgrst, 'reload schema';
