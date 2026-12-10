-- Fix: "Error running hook URI: pg-functions://postgres/public/custom_access_token_hook"
--
-- 1. The hook referenced the type app_role without a schema. Supabase Auth runs
--    the hook with its own search_path, so the type could not be found.
--    Now every name is schema-qualified and search_path is pinned.
-- 2. profiles has Row Level Security; the auth service role (supabase_auth_admin)
--    had no policy, so it could not see the row. Add a read-only policy for it.

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  r      text;
  claims jsonb := event -> 'claims';
begin
  select p.role::text into r
    from public.profiles p
   where p.id = (event ->> 'user_id')::uuid
     and p.active;

  claims := jsonb_set(claims, '{user_role}', coalesce(to_jsonb(r), 'null'::jsonb));
  return jsonb_set(event, '{claims}', claims);
end $$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select on table public.profiles to supabase_auth_admin;

drop policy if exists "auth hook reads profiles" on public.profiles;
create policy "auth hook reads profiles" on public.profiles
  as permissive for select
  to supabase_auth_admin
  using (true);
