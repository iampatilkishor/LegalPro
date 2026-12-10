-- Received is capped too.
--   1. "Received" for a fee (agreement cost, legal fees, stamp duty,
--      registration fee, DHC) can't go over that fee's amount on the case.
--   2. Everything received for a case can't go over its total due.
--   3. A fee's amount can't be lowered below what's already been paid
--      or received for it.
-- Replaces the two checks from 20261015020000_cap_payments.sql.
-- Run once in the Supabase SQL editor (after 20261015020000).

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

    if new.txn_type in ('paid', 'received') then
      -- Lock the case's amounts so two entries at once can't both slip through.
      select to_jsonb(f) into fin
        from public.draft_financials f where f.draft_id = new.draft_id for update;

      -- Paid / received for a fee can't go over that fee's amount on the case.
      if code in ('agreement_cost', 'legal_fees', 'stamp_duty', 'registration_fee', 'dhc') then
        allowed := coalesce((fin ->> code)::numeric, 0);
        select coalesce(sum(t.amount), 0) into already
          from public.financial_transactions t
         where t.draft_id = new.draft_id and t.head_id = new.head_id and t.txn_type = new.txn_type;
        if allowed = 0 then
          raise exception '% for this case is ₹0. Set it in Financial details first.', head_name;
        end if;
        if already + new.amount > allowed then
          raise exception '% % can''t be more than %. Already % %, so up to % can be added.',
            head_name, new.txn_type, public.rupees(allowed), new.txn_type, public.rupees(already),
            public.rupees(greatest(allowed - already, 0));
        end if;
      end if;

      -- Everything received can't go over the total due.
      if new.txn_type = 'received' then
        allowed := coalesce((fin ->> 'agreement_cost')::numeric, 0) + coalesce((fin ->> 'legal_fees')::numeric, 0)
                 + coalesce((fin ->> 'stamp_duty')::numeric, 0) + coalesce((fin ->> 'registration_fee')::numeric, 0)
                 + coalesce((fin ->> 'dhc')::numeric, 0);
        select coalesce(sum(t.amount), 0) into already
          from public.financial_transactions t
         where t.draft_id = new.draft_id and t.txn_type = 'received';
        if already + new.amount > allowed then
          raise exception 'Total received can''t be more than the total due of %. Already received %, so up to % can be added.',
            public.rupees(allowed), public.rupees(already), public.rupees(greatest(allowed - already, 0));
        end if;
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

-- Amounts can't drop below what's already been paid or received.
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
    select h.code, h.name, t.txn_type, sum(t.amount) as paid
      from public.financial_transactions t
      join public.financial_heads h on h.id = t.head_id
     where t.draft_id = new.draft_id and t.txn_type in ('paid', 'received')
       and h.code in ('agreement_cost', 'legal_fees', 'stamp_duty', 'registration_fee', 'dhc')
     group by h.code, h.name, t.txn_type
  loop
    new_amt := (to_jsonb(new) ->> r.code)::numeric;
    if r.paid > new_amt then
      raise exception '% can''t be less than % because that much is already %. Reverse the extra entry first.',
        r.name, public.rupees(r.paid), r.txn_type;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_financials_paid on public.draft_financials;
create trigger trg_financials_paid before update on public.draft_financials
  for each row execute function public.check_financials_paid();

notify pgrst, 'reload schema';
