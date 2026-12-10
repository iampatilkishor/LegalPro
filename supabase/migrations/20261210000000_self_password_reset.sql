-- Self-service password reset ("Forgot password?" and "Change password").
-- Lets a signed-in user record their own password change in the activity
-- log. (log_auth_event stays admin-only, for resets done from Users.)
-- Run once in the Supabase SQL editor.

create or replace function public.log_own_password_reset()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  insert into public.activity_logs (table_name, record_id, action, new_data, changed_by)
  select 'profiles', p.id::text, 'PASSWORD_RESET',
         jsonb_build_object('name', p.name, 'email', p.email),
         auth.uid()
    from public.profiles p
   where p.id = auth.uid();
end $$;

revoke execute on function public.log_own_password_reset() from public, anon;
grant execute on function public.log_own_password_reset() to authenticated;

notify pgrst, 'reload schema';
