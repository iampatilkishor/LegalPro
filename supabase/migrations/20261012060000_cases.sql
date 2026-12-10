-- Cases (drafts): tighter edit rights, no deleting, a list view for search,
-- and one function that saves a case, its purchasers and its amounts together
-- (all or nothing).

-- 0. Fix: get_agreement_cost used table names without a schema, so it failed
--    when called from functions that run with a strict search path.
create or replace function public.get_agreement_cost(
  p_project uuid, p_type uuid, p_on date default current_date)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select r.cost from public.project_agreement_rates r
      where r.project_id = p_project and r.agreement_type_id = p_type
        and r.effective_from <= p_on
      order by r.effective_from desc limit 1),
    (select t.default_cost from public.agreement_types t where t.id = p_type)
  )
$$;

-- 1. Only Drafting and Admin edit case details. Status changes made by other
--    roles' actions run through security-definer triggers, so they still work.
drop policy if exists "update" on public.drafts;
create policy "update" on public.drafts for update to authenticated
  using (public.has_role('admin', 'drafting'))
  with check (public.has_role('admin', 'drafting'));

-- 2. Cases are never deleted; cancel them instead.
drop policy if exists "delete" on public.drafts;
drop trigger if exists trg_no_delete on public.drafts;
create trigger trg_no_delete before delete on public.drafts
  for each row execute function public.block_master_delete();

-- 3. List view: one row per case with purchaser names, for search and display.
--    security_invoker = true, so each user's access rules still apply.
create or replace view public.case_list with (security_invoker = true) as
select
  d.id,
  d.case_no,
  d.project_id,
  p.name  as project_name,
  d.wing,
  d.flat_no,
  d.agreement_type_id,
  t.name  as agreement_type_name,
  d.status,
  d.registration_status,
  d.draft_by,
  u.name  as draft_by_name,
  d.created_at,
  coalesce(pu.names, '')  as purchaser_names,
  coalesce(pu.cnt, 0)     as purchaser_count
from public.drafts d
join public.projects p        on p.id = d.project_id
join public.agreement_types t on t.id = d.agreement_type_id
left join public.profiles u   on u.id = d.draft_by
left join lateral (
  select string_agg(dp.name, ', ' order by dp.sort_order, dp.created_at) as names,
         count(*) as cnt
    from public.draft_purchasers dp
   where dp.draft_id = d.id
) pu on true;

grant select on public.case_list to authenticated;

-- 4. Save a case in one go. Runs as the caller (security invoker), so RLS
--    and the activity log see the real user.
--    payload: { id?, project_id, wing, flat_no, agreement_type_id,
--               govt_value, stamp_duty, registration_fee,
--               purchasers: [{ id?, name, email, whatsapp }] }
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
    insert into public.drafts (project_id, wing, flat_no, agreement_type_id)
    values (v_project, nullif(payload ->> 'wing', ''), payload ->> 'flat_no', v_type)
    returning id into v_id;
    -- draft_financials row (with agreement cost) is created by trigger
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

    -- New project or agreement type → re-fill the agreement cost.
    if v_old.project_id <> v_project or v_old.agreement_type_id <> v_type then
      update public.draft_financials
         set agreement_cost = coalesce(public.get_agreement_cost(v_project, v_type), 0)
       where draft_id = v_id;
    end if;
  end if;

  update public.draft_financials
     set govt_value       = coalesce((payload ->> 'govt_value')::numeric, 0),
         stamp_duty       = coalesce((payload ->> 'stamp_duty')::numeric, 0),
         registration_fee = coalesce((payload ->> 'registration_fee')::numeric, 0)
   where draft_id = v_id;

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

-- 5. Cancel a case (admin or drafting). Status rules normally block hand
--    edits; this is the one sanctioned way to set "cancelled". It raises a
--    flag for this transaction only, which the status guard below honours.
--    (The flag can't be set through the API: only public functions are exposed.)
create or replace function public.guard_case_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and pg_trigger_depth() = 1
     and auth.uid() is not null
     and public.auth_role() <> 'admin'
     and coalesce(current_setting('app.cancel_case', true), '') <> 'on' then
    raise exception 'Case status changes automatically; only admin can set it by hand.';
  end if;
  return new;
end $$;

create or replace function public.cancel_case(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('admin', 'drafting') then
    raise exception 'Only Drafting or Admin can cancel a case.';
  end if;
  perform set_config('app.cancel_case', 'on', true);
  update public.drafts set status = 'cancelled'
   where id = p_id and status not in ('closed', 'cancelled');
  perform set_config('app.cancel_case', '', true);
end $$;

revoke execute on function public.cancel_case(uuid) from public, anon;
grant execute on function public.cancel_case(uuid) to authenticated;

notify pgrst, 'reload schema';
