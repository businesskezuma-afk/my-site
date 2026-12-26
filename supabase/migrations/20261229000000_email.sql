-- After customer_auth_rls. No live user data is migrated by this DDL.
begin;
set local lock_timeout='4s';
create schema mail_private;
revoke all on schema mail_private from public,anon,authenticated;
create table mail_private.owners(
  order_pk uuid primary key references public.orders(id) on delete cascade,
  customer uuid not null references auth.users(id) on delete cascade,
  payment text check(payment in ('submitted','verified')));
create index orders_by_customer on mail_private.owners(customer);
-- The empty preview fixture may lack a PK. Fail on duplicates instead of guessing ownership.
do $guard$begin
  if not exists(select from pg_constraint where conrelid='public.users'::regclass and contype in ('p','u')
    and conkey=array[(select attnum from pg_attribute where attrelid='public.users'::regclass and attname='id')]) then
    create unique index kez_legacy_unique on public.users(id);
  end if;
end $guard$;
create table mail_private.legacy(
  legacy_id bigint primary key references public.users(id),
  customer uuid unique not null references auth.users(id),
  approved_at timestamptz not null default now());
create table mail_private.preferences(customer uuid primary key references auth.users on delete cascade,
  orders boolean default true not null,support boolean default true not null);
create table mail_private.outbox(
  id uuid primary key default gen_random_uuid(), dedup text unique not null,
  kind text not null, customer uuid references auth.users on delete cascade,
  recipient text, summary jsonb not null default '{}', created_at timestamptz default now() not null,
  state text default 'queued' not null, attempts int default 0 not null,
  next_at timestamptz default now(), first_attempt timestamptz,
  lease uuid, provider_id text unique, event_at timestamptz,
  check ((kind='admin_order')=(customer is null)));
create index due_mail on mail_private.outbox(next_at) where state in ('queued','sending');
create table mail_private.events(event_id text primary key, received_at timestamptz default now());
alter table mail_private.owners enable row level security;
alter table mail_private.legacy enable row level security;
alter table mail_private.preferences enable row level security;
alter table mail_private.outbox enable row level security;
alter table mail_private.events enable row level security;
revoke all on all tables in schema mail_private from public,anon,authenticated;
alter default privileges in schema mail_private revoke execute on functions from public;

create function mail_private.enqueue(k text, ref text, uid uuid, details jsonb default '{}')
returns void language plpgsql security definer set search_path='' as $$
declare addr text;
begin
  if k<>'admin_order' then
    select email into addr from auth.users where id=uid and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until<=now());
    if addr is null then return; end if;
    if exists(select 1 from mail_private.preferences where customer=uid and
      case when k='support' then not support when k='welcome' then false else not orders end)
      then return; end if;
  end if;
  insert into mail_private.outbox(dedup,kind,customer,recipient,summary)
    values(k||':'||ref,k,uid,addr,details) on conflict(dedup) do nothing;
end $$;

create function mail_private.welcome() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.email_confirmed_at is not null and (tg_op='INSERT' or old.email_confirmed_at is null)
    and not (coalesce(new.raw_app_meta_data,'{}') ? 'legacy_pending') then
    perform mail_private.enqueue('welcome',new.id::text,new.id);
  end if;
  return new;
end $$;
create trigger kez_welcome after insert or update of email_confirmed_at on auth.users
  for each row execute function mail_private.welcome();

create function mail_private.order_event() returns trigger language plpgsql security definer set search_path='' as $$
declare item public.orders%rowtype; uid uuid; info jsonb; k text;
begin
  if tg_table_name='receipts' then
    -- Historical links have already been reviewed. Never replay old notifications.
    if exists(select 1 from mail_private.owners where order_pk=new.order_pk) then return new; end if;
    select * into strict item from public.orders where id=new.order_pk;
    if new.owner_hash like 'customer:%' then
      uid:=split_part(new.owner_hash,':',2)::uuid;
      insert into mail_private.owners(order_pk,customer) values(item.id,uid);
      update support_private.receipts set expires='infinity' where order_pk=item.id;
    end if;
  else
    item:=new;
    select customer into uid from mail_private.owners where order_pk=item.id;
  end if;
  info:=jsonb_build_object('order',item.order_id,'price',item.price,'status',item.status);
  if tg_table_name='receipts' then
    perform mail_private.enqueue('admin_order',item.id::text,null,info);
    perform mail_private.enqueue('order',item.id::text,uid,info);
  end if;
  k:=case item.status when 'Processing' then 'processing' when 'Completed' then 'completed' when 'Cancelled' then 'cancelled' end;
  if k is not null then perform mail_private.enqueue(k,item.id::text,uid,info); end if;
  return new;
end $$;
create trigger kez_checkout after insert on support_private.receipts for each row execute function mail_private.order_event();
create trigger kez_status after update of status on public.orders for each row
  when(old.status is distinct from new.status) execute function mail_private.order_event();

create function mail_private.reply() returns trigger language plpgsql security definer set search_path='' as $$
declare owner_key text;
begin
  select owner_hash into owner_key from support_private.threads where id=new.thread;
  if owner_key like 'customer:%' then
    perform mail_private.enqueue('support',new.seq::text,split_part(owner_key,':',2)::uuid);
  end if;
  return new;
end $$;
create trigger kez_reply after insert on support_private.posts for each row when(new.actor='admin') execute function mail_private.reply();

-- An authenticated user can report submission only for their own order.
-- Verification requires staff attestation after an independent payment check.
create function public.kez_payment(code text, action text) returns void
language plpgsql security definer set search_path='' as $$
declare item public.orders%rowtype; uid uuid;
begin
  select * into item from public.orders where order_id=code and status='Processing' for update;
  if action='submitted' then
    update mail_private.owners set payment=action where order_pk=item.id and customer=auth.uid() and payment is null returning customer into uid;
  elsif action='verified' and public.is_store_admin() then
    update mail_private.owners set payment=action where order_pk=item.id and payment='submitted' returning customer into uid;
  end if;
  if uid is null then raise exception 'Action unavailable'; end if;
  perform mail_private.enqueue(action,item.id::text,uid,jsonb_build_object('order',code,'price',item.price));
end $$;

create function public.kez_preferences(p_orders boolean default null,p_support boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Access denied'; end if;
  if p_orders is not null and p_support is not null then
    insert into mail_private.preferences values(auth.uid(),p_orders,p_support)
    on conflict(customer) do update set orders=excluded.orders,support=excluded.support;
  end if;
  return coalesce((select jsonb_build_object('orders',orders,'support',support) from mail_private.preferences
    where customer=auth.uid()),'{"orders":true,"support":true}');
end $$;

create function public.kez_mail_admin(retry_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_store_admin() then raise exception 'Staff only'; end if;
  if retry_id is not null then
    update mail_private.outbox set state='queued',next_at=now() where id=retry_id and state='failed'
      and provider_id is null and attempts<6 and first_attempt>now()-interval '23 hours';
    if not found then raise exception 'Not retryable'; end if;
  end if;
  return coalesce((select jsonb_agg(x order by created_at desc) from
    (select id,kind,coalesce(recipient,'Store admin') as recipient,state,created_at,attempts,
      (state='failed' and provider_id is null and attempts<6 and first_attempt>now()-interval '23 hours') as retryable
      from mail_private.outbox order by created_at desc limit 100) x),'[]');
end $$;
revoke all on function public.kez_payment(text,text),public.kez_preferences(boolean,boolean),public.kez_mail_admin(uuid) from public,anon;
grant execute on function public.kez_payment(text,text),public.kez_preferences(boolean,boolean),public.kez_mail_admin(uuid) to authenticated;
-- One service-only transport RPC. No arbitrary address or body parameters.
create function public.kez_transport(op text, arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare job mail_private.outbox%rowtype; delivery text:=arg->>'state'; evtime timestamptz;
begin
  if op='claim' then
    select * into job from mail_private.outbox where state in ('queued','sending') and next_at<=now()
      order by next_at limit 1 for update skip locked;
    if not found then return 'null'; end if;
    if job.first_attempt<=now()-interval '23 hours' or job.attempts>=6 then
      update mail_private.outbox set state='review' where id=job.id;
      return '{"skip":true}';
    end if;
    if job.customer is not null and not exists(
      select 1 from auth.users u left join mail_private.preferences p on p.customer=u.id
      where u.id=job.customer and u.email=job.recipient and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and case job.kind when 'welcome' then true when 'support' then coalesce(p.support,true) else coalesce(p.orders,true) end
    ) then
      update mail_private.outbox set state='suppressed' where id=job.id;
      return '{"skip":true}';
    end if;
    update mail_private.outbox set state='sending',attempts=attempts+1,lease=gen_random_uuid(),
      next_at=now()+interval '2 minutes',first_attempt=coalesce(first_attempt,now()) where id=job.id returning * into job;
    return jsonb_build_object('id',job.id,'lease',job.lease,'kind',job.kind,'recipient',job.recipient,'summary',job.summary);
  elsif op='settle' then
    update mail_private.outbox set provider_id=nullif(arg->>'provider',''),
      state=case when arg->>'provider' is not null then 'accepted'
        when arg->>'retry'='true' and attempts<4 then 'queued' else 'failed' end,
      next_at=now()+interval '1 minute'*power(2,attempts),lease=null
      where id=(arg->>'id')::uuid and state='sending' and lease=(arg->>'lease')::uuid;
    return to_jsonb(found);
  elsif op='event' and delivery in ('delivered','failed','complained','bounced','delayed','suppressed','sent') then
    select * into job from mail_private.outbox where provider_id=arg->>'provider' for update;
    if not found then return 'false'; end if;
    insert into mail_private.events(event_id) values(arg->>'event') on conflict do nothing;
    if not found then return 'true'; end if;
    evtime:=(arg->>'time')::timestamptz;
    update mail_private.outbox set state=delivery,event_at=evtime where id=job.id
      and (event_at is null or event_at<=evtime) and state not in ('bounced','complained','failed','suppressed')
      and (state<>'delivered' or delivery in ('bounced','complained'));
    return 'true';
  end if;
  raise exception 'Unsupported operation';
end $$;
revoke all on function public.kez_transport(text,jsonb) from public,anon,authenticated;
grant execute on function public.kez_transport(text,jsonb) to service_role;
revoke all on all functions in schema mail_private from public,anon,authenticated;
commit;
