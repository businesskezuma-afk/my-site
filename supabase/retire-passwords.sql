-- Separate, irreversible after commit. Review dependencies and verify backup first.
-- A transaction-local opt-in is required. Deliberately no CASCADE.
do $$begin
  if current_setting('kez.approved_password_retirement',true) is distinct from 'reviewed' then
    raise exception 'Password retirement needs separate approval';
  end if;
  alter table public.users drop column password;
end $$;
