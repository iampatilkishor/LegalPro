-- Built-in document types are used by the app's upload screens, so they can
-- be renamed but not deactivated. Types admin adds later can be deactivated.

alter table public.document_types
  add column if not exists is_system boolean not null default false;

update public.document_types
   set is_system = true
 where code in ('draft_file', 'dhc_challan', 'stamp_duty_challan', 'certified_copy_challan',
                'payment_proof', 'expense_proof', 'registered_document', 'other');

create or replace function public.protect_document_types()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.code <> old.code or new.folder <> old.folder then
    raise exception 'Document type code and folder are fixed; only the label can change.';
  end if;
  if new.is_system <> old.is_system then
    raise exception 'The built-in flag can''t be changed.';
  end if;
  if old.is_system and not new.active then
    raise exception 'Built-in document type "%" can only be renamed.', old.label;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
