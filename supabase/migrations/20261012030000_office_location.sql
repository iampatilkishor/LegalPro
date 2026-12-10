-- SRO office location details: district and Google Maps link.
alter table public.offices
  add column if not exists district text,
  add column if not exists maps_url text;

alter table public.offices drop constraint if exists offices_maps_url_check;
alter table public.offices add constraint offices_maps_url_check
  check (maps_url is null or maps_url ~* '^https://');

-- Make the API pick up the new columns right away.
notify pgrst, 'reload schema';
