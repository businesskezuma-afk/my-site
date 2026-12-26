\ir auth-db.sql
alter table auth.users add column email text;
alter table public.orders add column user_id text;
-- Exercise sandbox without a legacy primary key.
\ir ../supabase/migrations/20261229000000_email.sql
\ir ../supabase/legacy-reviewed.sql
begin;
do $test$
declare
  customer uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid();
  principal text:='customer:'||customer;
  payload jsonb:=jsonb_build_object('request',gen_random_uuid(),'item','DG-test','payment','GCash');
  code text; job jsonb; ev jsonb; th uuid;
begin
  assert not has_function_privilege('authenticated','public.kez_transport(text,jsonb)','execute');
  assert not has_function_privilege('anon','public.kez_payment(text,text)','execute');
  assert not has_schema_privilege('authenticated','mail_private','usage');
  insert into auth.users(id,email,raw_app_meta_data) values(customer,'tester@example.invalid','{}'),(staff,'staff@example.invalid','{"store_admin":true}');
  assert (select count(*) from mail_private.outbox)=0;
  update auth.users set email_confirmed_at=now() where id in (customer,staff);
  update auth.users set email_confirmed_at=now() where id=customer;
  assert (select count(*) from mail_private.outbox where kind='welcome')=2;
  insert into public.users(id,email) values (9,'tester@example.invalid');
  insert into public.orders(order_id,user_id) values('ORD-HISTORIC','9');
  begin perform mail_private.adopt_legacy(9,staff); raise exception 'wrong identity'; exception when raise_exception then assert sqlerrm='Verified customer required'; end;
  assert mail_private.adopt_legacy(9,customer)=1;
  assert (select count(*) from mail_private.outbox)=2;
  assert public.support_action('history',principal,'{}')->0->>'order_id'='ORD-HISTORIC';
  code:=public.support_action('checkout',principal,payload)->>'code';
  assert code=public.support_action('checkout',principal,payload)->>'code';
  assert public.support_action('history','customer:'||staff,'{}')='[]';
  assert (select count(*) from mail_private.outbox where kind in ('order','admin_order','processing'))=3;
  perform set_config('test.uid',staff::text,true);
  begin perform public.kez_payment(code,'submitted'); raise exception 'cross-account'; exception when raise_exception then assert sqlerrm='Action unavailable'; end;
  perform set_config('test.uid',customer::text,true);
  begin perform public.kez_mail_admin(); raise exception 'admin'; exception when raise_exception then assert sqlerrm='Staff only'; end;
  perform public.kez_payment(code,'submitted');
  begin perform public.kez_payment(code,'verified'); raise exception 'self approval'; exception when raise_exception then assert sqlerrm='Action unavailable'; end;
  perform set_config('test.uid',staff::text,true);
  perform public.kez_payment(code,'verified');
  assert jsonb_array_length(public.kez_mail_admin())=7;
  update public.orders set status='Completed' where order_id=code;
  update public.orders set status='Completed' where order_id=code;
  assert (select count(*) from mail_private.outbox where kind='completed')=1;
  insert into support_private.threads(owner_hash) values(principal) returning id into th;
  insert into support_private.posts(thread,actor,body) values(th,'admin','private');
  assert (select count(*) from mail_private.outbox where kind='support')=1;
  perform set_config('test.uid',customer::text,true);
  perform public.kez_preferences(true,false);
  insert into support_private.posts(thread,actor,body) values(th,'admin','private again');
  assert (select count(*) from mail_private.outbox where kind='support')=1;
  job:=public.kez_transport('claim');
  assert job->>'lease' is not null;
  assert public.kez_transport('settle',job||'{"provider":"provider1"}')='true';
  assert public.kez_transport('settle',job||'{"provider":"provider1"}')='false';
  ev:=jsonb_build_object('event','evt1','state','delivered','provider','provider1','time',now());
  perform public.kez_transport('event',ev);
  perform public.kez_transport('event',ev);
  perform public.kez_transport('event',ev||'{"event":"evt2","state":"sent"}');
  assert (select count(*) from mail_private.events)=2;
  assert (select state from mail_private.outbox where provider_id='provider1')='delivered';
end $test$;
rollback;
