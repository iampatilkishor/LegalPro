-- Projects: rate history is permanent once a rate has started, and each
-- project has at most one main (primary) builder contact.

-- 1. A rate whose start date has arrived may already have been used on cases.
--    Lock it: changing a price means adding a new rate with a new start date.
--    Rates that haven't started yet can still be corrected or removed.
create or replace function public.protect_started_rates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.effective_from <= current_date then
    raise exception 'This rate started on % and may be in use. Add a new rate with a later start date instead.',
      to_char(old.effective_from, 'DD Mon YYYY');
  end if;
  if tg_op = 'UPDATE' and new.effective_from <= current_date then
    raise exception 'A corrected rate must still start in the future.';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_protect_started_rates on public.project_agreement_rates;
create trigger trg_protect_started_rates
  before update or delete on public.project_agreement_rates
  for each row execute function public.protect_started_rates();

alter table public.project_agreement_rates drop constraint if exists project_agreement_rates_cost_check;
alter table public.project_agreement_rates add constraint project_agreement_rates_cost_check check (cost >= 0);

-- 2. One main contact per project.
create unique index if not exists project_contacts_one_primary
  on public.project_contacts (project_id) where is_primary;

notify pgrst, 'reload schema';
