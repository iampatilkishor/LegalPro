-- Log events that happen in Supabase Auth (not in our tables), such as an
-- admin setting a new password. Table triggers can't see these, so the app
-- calls public.log_auth_event() right after the Auth call succeeds.

alter table public.activity_logs drop constraint if exists activity_logs_action_check;
alter table public.activity_logs add constraint activity_logs_action_check
  check (action in ('INSERT', 'UPDATE', 'DELETE', 'PASSWORD_RESET'));

create or replace function public.log_auth_event(p_action text, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.auth_role() <> 'admin' then
    raise exception 'Only admin can log account events';
  end if;
  if p_action not in ('PASSWORD_RESET') then
    raise exception 'Unknown event %', p_action;
  end if;

  insert into public.activity_logs (table_name, record_id, action, new_data, changed_by)
  select 'profiles', p.id::text, p_action,
         jsonb_build_object('name', p.name, 'email', p.email),
         auth.uid()
    from public.profiles p
   where p.id = p_user_id;
end $$;

revoke execute on function public.log_auth_event(text, uuid) from public, anon;
grant execute on function public.log_auth_event(text, uuid) to authenticated;
