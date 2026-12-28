\ir legacy-security.sql
create table auth.sessions(id uuid primary key, user_id uuid, factor_id uuid, aal text, not_after timestamptz);
create table auth.mfa_factors(id uuid primary key, user_id uuid, status text, factor_type text);
create or replace function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
\ir ../supabase/migrations/20261230000000_staff_mfa.sql
begin;
set local test.uid='00000000-0000-0000-0000-000000000001';
set local test.jwt='{"aal":"aal1","session_id":"00000000-0000-0000-0000-000000000002"}';
update auth.users set raw_app_meta_data='{"store_admin":true}' where id=auth.uid();
insert into auth.mfa_factors values ('00000000-0000-0000-0000-000000000003',auth.uid(),'verified','totp');
insert into auth.sessions select '00000000-0000-0000-0000-000000000002',auth.uid(),id,'aal2',null from auth.mfa_factors;
set local role authenticated;
do $$begin
  assert not has_function_privilege('anon','public.staff_mfa_ok(text)','execute');
  assert not public.is_store_admin();
  assert (select count(*) from public.orders)=0;
  update public.orders set status='Completed'; assert not found;
  begin insert into storage.objects values('images'); assert false; exception when insufficient_privilege then null; end;
end$$;
set local test.jwt='{"aal":"aal2","session_id":"00000000-0000-0000-0000-000000000002"}';
do $$begin
  assert public.is_store_admin();
  assert not public.staff_mfa_ok('support_admin');
  assert (select count(*) from public.orders)>0;
  insert into storage.objects values('images');
end$$;
reset role;
update auth.users set raw_app_meta_data='{"support_admin":true}' where id=auth.uid();
do $$begin assert not public.is_store_admin(); assert public.staff_mfa_ok('support_admin'); end$$;
update auth.mfa_factors set status='unverified';
do $$begin assert not public.staff_mfa_ok('support_admin'); end$$;
update auth.mfa_factors set status='verified';
update auth.sessions set not_after=now()-interval '1 second';
do $$begin assert not public.staff_mfa_ok('support_admin'); end$$;
delete from auth.sessions;
do $$begin assert not public.staff_mfa_ok('support_admin'); end$$;
rollback;
