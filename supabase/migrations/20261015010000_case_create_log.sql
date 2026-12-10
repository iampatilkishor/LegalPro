-- Activity log fix: creating a case showed "Changed Case financials"
-- right after "Added". The financials row was created empty by a trigger
-- and then filled in by a second statement. Now the row is created with
-- all its amounts in one go, so a new case logs only "Added" entries.
-- Editing a case also writes its amounts in one statement (one "Changed"
-- entry instead of two when the project or agreement type changes).
-- Run once in the Supabase SQL editor.

-- Fees for the case being created, handed over by save_case for this
-- transaction only. Absent → zeros, as before.
create or replace function public.init_draft_financials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fees jsonb := coalesce(nullif(current_setting('app.new_case_fees', true), ''), '{}')::jsonb;
begin
  insert into public.draft_financials (draft_id, agreement_cost, govt_value, stamp_duty, registration_fee)
  values (
    new.id,
    coalesce(public.get_agreement_cost(new.project_id, new.agreement_type_id), 0),
    coalesce((fees ->> 'govt_value')::numeric, 0),
    coalesce((fees ->> 'stamp_duty')::numeric, 0),
    coalesce((fees ->> 'registration_fee')::numeric, 0)
  )
  on conflict (draft_id) do nothing;
  return new;
end $$;

create or replace function public.save_case(payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id        uuid := nullif(payload ->> 'id', '')::uuid;
  v_project   uuid := (payload ->> 'project_id')::uuid;
  v_type      uuid := (payload ->> 'agreement_type_id')::uuid;
  v_old       record;
  v_keep      uuid[];
  p           jsonb;
  i           int := 0;
begin
  if jsonb_array_length(coalesce(payload -> 'purchasers', '[]'::jsonb)) = 0 then
    raise exception 'Add at least one purchaser.';
  end if;

  if v_id is null then
    -- The financials row is created by trigger with these amounts.
    perform set_config('app.new_case_fees', jsonb_build_object(
      'govt_value', payload -> 'govt_value',
      'stamp_duty', payload -> 'stamp_duty',
      'registration_fee', payload -> 'registration_fee')::text, true);
    insert into public.drafts (project_id, wing, flat_no, agreement_type_id)
    values (v_project, nullif(payload ->> 'wing', ''), payload ->> 'flat_no', v_type)
    returning id into v_id;
    perform set_config('app.new_case_fees', '', true);
  else
    select project_id, agreement_type_id, status into v_old
      from public.drafts where id = v_id;
    if not found then
      raise exception 'Case not found.';
    end if;
    if v_old.status in ('closed', 'cancelled') then
      raise exception 'This case is % and can''t be edited.', v_old.status;
    end if;

    update public.drafts
       set project_id = v_project,
           wing = nullif(payload ->> 'wing', ''),
           flat_no = payload ->> 'flat_no',
           agreement_type_id = v_type
     where id = v_id;

    -- One statement → one log entry. A new project or agreement type
    -- re-fills the agreement cost.
    update public.draft_financials
       set agreement_cost = case
             when v_old.project_id <> v_project or v_old.agreement_type_id <> v_type
               then coalesce(public.get_agreement_cost(v_project, v_type), 0)
             else agreement_cost end,
           govt_value       = coalesce((payload ->> 'govt_value')::numeric, 0),
           stamp_duty       = coalesce((payload ->> 'stamp_duty')::numeric, 0),
           registration_fee = coalesce((payload ->> 'registration_fee')::numeric, 0)
     where draft_id = v_id;
  end if;

  -- Purchasers: update kept ones, add new ones, remove the rest.
  select coalesce(array_agg((x ->> 'id')::uuid), '{}')
    into v_keep
    from jsonb_array_elements(payload -> 'purchasers') x
   where nullif(x ->> 'id', '') is not null;

  delete from public.draft_purchasers
   where draft_id = v_id and not (id = any (v_keep));

  for p in select * from jsonb_array_elements(payload -> 'purchasers') loop
    i := i + 1;
    if nullif(p ->> 'id', '') is not null then
      update public.draft_purchasers
         set name = p ->> 'name',
             email = nullif(p ->> 'email', ''),
             whatsapp = nullif(p ->> 'whatsapp', ''),
             sort_order = i
       where id = (p ->> 'id')::uuid and draft_id = v_id;
    else
      insert into public.draft_purchasers (draft_id, name, email, whatsapp, sort_order)
      values (v_id, p ->> 'name', nullif(p ->> 'email', ''), nullif(p ->> 'whatsapp', ''), i);
    end if;
  end loop;

  return v_id;
end $$;

revoke execute on function public.save_case(jsonb) from public, anon;
grant execute on function public.save_case(jsonb) to authenticated;

notify pgrst, 'reload schema';
