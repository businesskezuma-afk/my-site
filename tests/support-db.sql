-- Run only in a disposable, empty local PostgreSQL cluster via psql -X -v ON_ERROR_STOP=1
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
create schema realtime;
create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select pg_notify('test','refresh')$$;
create table public.messages(id bigint);
create table public.conversations(id text);
create table public.orders(id uuid primary key default gen_random_uuid(),order_id text unique,customer_name text,
  contact_info text,item_id text,game text,price text,payment_method text,status text,date_added date);
create table public.accounts(id text primary key,price numeric,game text,status text);
insert into public.accounts values('DG-test',149,'Digital Goods','Available');
grant all on public.orders,public.messages,public.conversations to anon,authenticated;
create policy unsafe on public.orders for all using(true) with check(true);
\ir ../supabase/migrations/20261227000000_support.sql
begin;
do $test$
declare
  req uuid:=gen_random_uuid();
  payload jsonb:=jsonb_build_object('request',req,'item','DG-test','payment','GCash');
  receipt jsonb;
  code text;
  result jsonb;
  thread_id uuid;
  prompt jsonb;
begin
  assert not has_function_privilege('anon','public.support_action(text,text,jsonb)','execute');
  assert not has_table_privilege('anon','public.orders','select');
  assert not has_table_privilege('authenticated','public.messages','insert');
  assert public.support_action('limit','ip','{"max":1}')='true';
  assert public.support_action('limit','ip','{"max":1}')='false';
  receipt:=public.support_action('checkout','a',payload);
  assert receipt=public.support_action('checkout','a',payload);
  assert (select count(*) from public.orders)=1;
  code:=receipt->>'code';
  assert public.support_action('history','b','{}')='[]';
  assert public.support_action('history','a','{}')->0->>'order_id'=code;
  prompt:=jsonb_build_object('request',gen_random_uuid(),'code',code,'text',code);
  perform public.support_action('send','b',prompt);
  assert public.support_action('read','b','{}')::text not like '%Processing%';
  perform public.support_action('send','a',prompt);
  perform public.support_action('send','a',prompt);
  result:=public.support_action('read','a','{}');
  assert jsonb_array_length(result->'posts')=2;
  assert result::text like '%Processing%';
  thread_id:=(result->>'thread')::uuid;
  update public.orders set status='Completed';
  update public.orders set status='Completed';
  assert (select count(*) from support_private.posts where body like '%Completed%')=1;
  assert public.support_action('read','b','{}')::text not like '%Completed%';
  prompt:=jsonb_build_object('request',gen_random_uuid(),'text','Kumusta');
  result:=public.support_action('send','a',prompt);
  assert result->'context'='["Kumusta"]'::jsonb;
  assert public.support_action('send','a',prompt)?'generate';
  assert (select count(*) from support_private.posts where body='Kumusta')=1;
  perform public.support_action('reply','staff:1',jsonb_build_object('thread',thread_id,'request',gen_random_uuid(),'text','Agent here'));
  perform public.support_action('finish','a',prompt||jsonb_build_object('thread',thread_id,'text','Late AI'));
  assert public.support_action('read','a','{}')::text not like '%Late AI%';
  assert public.support_action('read','a','{}')->>'mode'='human';
  update support_private.threads set updated_at=now()-interval '11 minutes';
  perform support_private.expire();
  assert public.support_action('list','staff:1','{}')='[]';
  assert (select count(*) from support_private.posts where thread=thread_id)>0;
  assert public.support_action('read','a','{}')->>'mode'='archived';
end $test$;
rollback;
