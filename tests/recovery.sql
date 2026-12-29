\ir staff-mfa.sql
\ir ../supabase/migrations/20270103000000_order_recovery.sql
begin;
set local test.uid='00000000-0000-0000-0000-000000000001';
set local test.jwt='{"aal":"aal1","session_id":"00000000-0000-0000-0000-000000000002"}';
update auth.users set raw_app_meta_data='{"store_admin":true}' where id=auth.uid();
insert into auth.mfa_factors values ('00000000-0000-0000-0000-000000000003',auth.uid(),'verified','totp');
insert into auth.sessions select '00000000-0000-0000-0000-000000000002',auth.uid(),id,'aal2',null from auth.mfa_factors;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-0000-0000-000000000004','a@example.invalid',now()),
 ('00000000-0000-0000-0000-000000000005','b@example.invalid',now());
insert into public.orders(order_id,status) values ('QA-OLD','Completed'),('QA-SKIP','Completed');
insert into mail_private.recoverable select id,order_id from public.orders where order_id='QA-OLD';
set local role authenticated;
do $$begin
 assert not has_function_privilege('anon','public.kez_recovery(text,jsonb)','execute');
 begin perform public.kez_recovery('queue');assert false;exception when raise_exception then assert sqlerrm='Access denied';end;
end$$;
set local test.uid='00000000-0000-0000-0000-000000000004';
do $$begin
 perform public.kez_recovery('request','{"code":"QA-OLD"}');
 perform public.kez_recovery('request','{"code":"QA-OLD"}');
 assert jsonb_array_length(public.kez_recovery('mine'))=1;
 begin perform public.kez_recovery('queue');assert false;exception when raise_exception then assert sqlerrm='Access denied';end;
end$$;
set local test.uid='00000000-0000-0000-0000-000000000005';
do $$begin
 assert public.kez_recovery('mine')='[]'::jsonb;
 perform public.kez_recovery('request','{"code":"QA-OLD"}');
 perform public.kez_recovery('request','{"code":"QA-SKIP"}');
end$$;
set local test.uid='00000000-0000-0000-0000-000000000001';
set local test.jwt='{"aal":"aal2","session_id":"00000000-0000-0000-0000-000000000002"}';
do $$declare a jsonb; b jsonb; c jsonb; q jsonb:=public.kez_recovery('queue');begin
 select value into strict a from jsonb_array_elements(q) where value->>'customer' like '%004';
 select value into strict b from jsonb_array_elements(q) where value->>'customer' like '%005' and value->>'code'='QA-OLD';
 select value into strict c from jsonb_array_elements(q) where value->>'code'='QA-SKIP';
 begin perform public.kez_recovery('approve',a||'{"reference":"CASE-123456"}');assert false;exception when raise_exception then assert sqlerrm='Verification required';end;
 perform public.kez_recovery('approve',a||'{"reference":"CASE-123456","verified":true}');
 begin perform public.kez_recovery('approve',b||'{"reference":"CASE-123457","verified":true}');assert false;exception when no_data_found then null;end;
 begin perform public.kez_recovery('approve',c||'{"reference":"CASE-123458","verified":true}');assert false;exception when no_data_found then null;end;
 perform public.kez_recovery('decline',b||'{"reference":"CASE-123457"}');
end$$;
reset role;
do $$begin
 assert public.support_action('history','customer:00000000-0000-0000-0000-000000000004','{}')->0->>'order_id'='QA-OLD';
 assert public.support_action('history','customer:00000000-0000-0000-0000-000000000005','{}')='[]'::jsonb;
 assert (select count(*) from mail_private.recovery where reviewer=auth.uid())=2;
end$$;
rollback;
