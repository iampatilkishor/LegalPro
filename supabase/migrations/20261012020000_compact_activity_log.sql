-- Smaller activity log.
-- Edits (UPDATE) now store only what changed, plus a few identifying fields
-- so the log can still say WHICH record it was (e.g. the user's name or the
-- case number). Adds keep the new record, deletes keep the old one.
-- Existing log entries are left as they are (the log can't be edited).

create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec  jsonb := to_jsonb(coalesce(new, old));
  diff jsonb;
  ident jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value))
      into diff
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value
       and n.key not in ('updated_at', 'updated_by');
    if diff is null then
      return new;  -- nothing really changed
    end if;

    -- Just enough to name the record in the log.
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
      into ident
      from jsonb_each(rec)
     where key in ('name', 'label', 'email', 'case_no', 'flat_no', 'wing',
                   'customer_name', 'receiver_name', 'draft_id', 'project_id')
       and value <> 'null'::jsonb;
  end if;

  insert into public.activity_logs
    (table_name, record_id, action, old_data, new_data, changed_fields, changed_by)
  values (
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'draft_id'),
    tg_op,
    case when tg_op = 'DELETE' then to_jsonb(old) end,
    case when tg_op = 'INSERT' then to_jsonb(new)
         when tg_op = 'UPDATE' then ident end,
    diff,
    auth.uid()
  );
  return coalesce(new, old);
end $$;
