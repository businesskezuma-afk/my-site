-- Fresh disposable cluster only. No Supabase or network connections.
\set ON_ERROR_STOP on
set plpgsql.check_asserts=on;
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
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001',now(),null,null,'{"support_admin":true}','{"store_admin":true}');
create table public.users(id bigint,email text,password text);
create table public.settings(key text,value text);
create table public.vouches(id serial,order_code text,customer_name text,status text,rating int,feedback text);
create schema storage;
create table storage.objects(bucket_id text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant all on storage.objects to anon,authenticated;
create policy unsafe on storage.objects using(true);
grant all on public.users,public.settings,public.accounts,public.vouches to anon,authenticated;
grant select(password) on public.users to anon;
create policy unsafe on public.users using(true);
create policy unsafe on public.accounts using(true);
insert into public.settings values('private','hidden'),('shop_status','open');
insert into public.accounts values('hidden',1,'test','Hidden');
insert into public.orders(order_id,status) values('test','Pending');
insert into public.vouches(status,order_code) values('Approved','private');
alter table auth.users add column email text;
alter table public.orders add column user_id text;
alter table public.accounts add column listing_type text,add column account text;
alter table public.vouches add column game text,add column item_id text,add column date_added date,add column price numeric,add column image_url text;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
alter table storage.objects add column name text;
create table auth.sessions(id uuid primary key,user_id uuid,factor_id uuid,aal text,not_after timestamptz);
create table auth.mfa_factors(id uuid primary key,user_id uuid,status text,factor_type text);
create or replace function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
alter table public.accounts alter column price type text using price::text;
\ir ../supabase/migrations/20261223000000_add_product_description.sql
\ir ../supabase/migrations/20261227000000_support.sql
\ir ../supabase/migrations/20261228000000_customer_auth_rls.sql
\ir ../supabase/migrations/20261229000000_email.sql
\ir ../supabase/migrations/20261230000000_stock.sql
\ir ../supabase/migrations/20261230000001_staff_mfa.sql
\ir ../supabase/migrations/20261231000000_activity.sql
\ir ../supabase/migrations/20270101000000_reviews.sql
\ir ../supabase/migrations/20270102000000_controls.sql
\ir ../supabase/migrations/20270103000000_order_recovery.sql
\ir ../supabase/migrations/20270104000000_item_price.sql
set kez.local_rehearsal='on';
\ir ../supabase/migrations/20270104000001_stock_expiry.sql
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('00000000-0000-0000-0000-000000000009','staff@example.invalid',now(),'{"store_admin":true}'),
('00000000-0000-0000-0000-000000000008','user@example.invalid',now(),'{}');
select set_config('test.uid','00000000-0000-0000-0000-000000000009',false);
set test.jwt='{"aal":"aal2","session_id":"00000000-0000-0000-0000-000000000002"}';
insert into auth.mfa_factors values ('00000000-0000-0000-0000-000000000003',auth.uid(),'verified','totp');
insert into auth.sessions select '00000000-0000-0000-0000-000000000002',auth.uid(),id,'aal2',null from auth.mfa_factors;
begin;
\ir item-price-expiry.sql
rollback;
-- Offline adapters cannot send HTTP requests or run background jobs.
create schema cron;
create table cron.job(jobid bigint generated always as identity,jobname text unique,schedule text,command text,
  active boolean default true,username text default current_user,database text default current_database());
create function cron.schedule(text,text,text) returns bigint language sql as $$
  insert into cron.job(jobname,schedule,command) values($1,$2,$3)
  on conflict(jobname) do update set schedule=$2,command=$3 returning jobid
$$;
create schema net;
create table net.calls(endpoint text);
create function net.http_post(url text,body jsonb,params jsonb default '{}',headers jsonb default '{}',timeout_milliseconds integer default 1000)
returns bigint language sql as $$ insert into net.calls values(url) returning 1::bigint $$;
create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values ('kez_dispatch_secret',repeat('x',32)),('kez_preview_bypass','dummy'),
('kez_dispatch_origin','https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app');
\ir ../supabase/migrations/20270104000002_reconcile_jobs.sql
\ir ../supabase/migrations/20270104000002_reconcile_jobs.sql
\ir ../supabase/schedule-email.sql
\ir ../supabase/schedule-email.sql
insert into support_private.threads(owner_hash,updated_at) values ('offline',now()-interval '11 minutes');
insert into mail_private.outbox(dedup,kind) values ('offline','admin_order');
do $$declare cmd text;
begin
  assert not exists(select from net.calls);
  assert (select count(*)=3 from cron.job);
  assert not has_function_privilege('authenticated','mail_private.dispatch(boolean)','execute');
  for cmd in select command from cron.job loop execute cmd; end loop;
  assert (select mode='archived' from support_private.threads where owner_hash='offline');
  assert (select count(*)=1 from net.calls where endpoint like '%/api/email-dispatch');
end $$;
\ir item-fields.sql
\ir ../supabase/migrations/20270106000000_private_recovery.sql
