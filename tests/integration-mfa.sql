\ir lab-payment.sql
create table auth.sessions(id uuid primary key,user_id uuid,factor_id uuid,aal text,not_after timestamptz);
create table auth.mfa_factors(id uuid primary key,user_id uuid,status text,factor_type text);
create or replace function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
\ir ../supabase/migrations/20261230000001_staff_mfa.sql
\ir ../supabase/sandbox/staff-mfa.sql
begin;
set local test.uid='00000000-0000-0000-0000-000000000001';
set local test.jwt='{"aal":"aal1","session_id":"00000000-0000-0000-0000-000000000002"}';
insert into inventory_lab.staff values(auth.uid(),now()+interval '5 minutes');
insert into auth.mfa_factors values ('00000000-0000-0000-0000-000000000003',auth.uid(),'verified','totp');
insert into auth.sessions select '00000000-0000-0000-0000-000000000002',auth.uid(),id,'aal2',null from auth.mfa_factors;
set local role authenticated;
do $$begin
 assert public.kez_lab_member();
 begin perform public.kez_lab_catalog('admin');assert false;exception when raise_exception then assert sqlerrm='Staff access denied';end;
end $$;
set local test.jwt='{"aal":"aal2","session_id":"00000000-0000-0000-0000-000000000002"}';
do $$begin
 assert public.kez_lab_staff('list') is not null;
 assert public.kez_lab_catalog('admin') is not null;
 assert not public.is_store_admin();
 assert (select count(*) from public.orders)=0;
end $$;
reset role;
update inventory_lab.staff set until_at=now() where uid=auth.uid();
set local role authenticated;
do $$begin
 assert not public.kez_lab_member();
 begin perform public.kez_lab_staff('list');assert false;exception when raise_exception then assert sqlerrm='Staff access denied';end;
end $$;
rollback;
