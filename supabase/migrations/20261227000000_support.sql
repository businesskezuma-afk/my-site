-- Apply to an isolated project first. No legacy transcript is copied into AI context.
begin;
create schema if not exists support_private;
revoke all on schema support_private from public, anon, authenticated;
create table support_private.threads(
  id uuid primary key default gen_random_uuid(), owner_hash text not null,
  mode text not null default 'ai' check(mode in ('ai','human','archived')),
  updated_at timestamptz not null default now(), watch uuid, pending uuid
);
create unique index one_open_thread on support_private.threads(owner_hash) where mode <> 'archived';
create index active_watch on support_private.threads(watch) where mode <> 'archived';
create table support_private.posts(
  seq bigint generated always as identity primary key,
  thread uuid not null references support_private.threads, actor text not null,
  body text not null check(length(body) between 1 and 2000), sent_at timestamptz default now()
);
create index thread_posts on support_private.posts(thread,seq);
create table support_private.receipts(
  order_pk uuid primary key references public.orders(id) on delete cascade,
  owner_hash text not null, expires timestamptz not null default now()+interval '30 days'
);
create index by_owner on support_private.receipts(owner_hash);
create table support_private.requests(
  principal text, request_id uuid, result jsonb not null, created_at timestamptz default now(),
  primary key(principal,request_id)
);
create table support_private.buckets(k text primary key, hits integer not null, until_at timestamptz not null);
alter table support_private.threads enable row level security;
alter table support_private.posts enable row level security;
alter table support_private.receipts enable row level security;
alter table support_private.requests enable row level security;
alter table support_private.buckets enable row level security;

-- Keep all direct chat access closed. Only explicitly designated Auth staff manage orders.
alter table public.messages enable row level security;
alter table public.conversations enable row level security;
alter table public.orders enable row level security;
revoke all on public.messages, public.conversations, public.orders from public, anon, authenticated;
do $$
declare p record;
begin
  for p in select * from pg_policies where schemaname='public' and tablename in ('messages','conversations','orders') loop
    execute format('drop policy %I on public.%I', p.policyname,p.tablename);
  end loop;
end $$;
grant select,update(status) on public.orders to authenticated;
create policy staff_orders on public.orders for all to authenticated
 using ((auth.jwt()->'app_metadata'->>'support_admin')='true')
 with check ((auth.jwt()->'app_metadata'->>'support_admin')='true');

-- Broadcast invalidation only. No browser receives a database row through Realtime.
create function support_private.signal() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform realtime.send('{}'::jsonb,'refresh','support:'||new.thread::text,false);
  perform realtime.send('{}'::jsonb,'refresh','support:staff',false);
  return new;
exception when others then
  raise warning 'Support broadcast unavailable (%); polling remains enabled',sqlstate;
  return new;
end $$;
create trigger support_signal after insert on support_private.posts for each row execute function support_private.signal();

create function support_private.notify_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status is distinct from old.status and new.status in ('Processing','Completed','Cancelled') then
    insert into support_private.posts(thread,actor,body)
      select t.id,'order',new.order_id||' · '||new.status
      from support_private.threads t join support_private.receipts r
        on r.order_pk=t.watch and r.owner_hash=t.owner_hash
      where t.watch=new.id and t.mode<>'archived' and r.expires>now()
        and t.updated_at>now()-interval '10 minutes';
  end if;
  return new;
end $$;
create trigger support_status after update of status on public.orders for each row execute function support_private.notify_status();

create function support_private.expire() returns void language plpgsql security definer set search_path='' as $$
begin
  update support_private.threads set mode='archived',pending=null,watch=null
    where mode<>'archived' and updated_at<=now()-interval '10 minutes';
  delete from support_private.buckets where until_at<now();
  delete from support_private.requests where created_at<now()-interval '30 days';
  delete from support_private.receipts where expires<now();
end $$;

-- Single service-only transaction boundary. No caller-supplied SQL or model-chosen identifiers.
create function public.support_action(op text, principal text, arg jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  t support_private.threads%rowtype;
  ord public.orders%rowtype;
  product public.accounts%rowtype;
  rid uuid := (arg->>'request')::uuid;
  tid uuid := (arg->>'thread')::uuid;
  msg text := arg->>'text';
  staff boolean := principal like 'staff:%';
  answer jsonb := '{}';
  n int;
  cached jsonb;
begin
  if op='limit' then
    insert into support_private.buckets as b values(principal,1,now()+interval '1 minute')
    on conflict(k) do update set hits=case when b.until_at<=now() then 1 else b.hits+1 end,
      until_at=case when b.until_at<=now() then now()+interval '1 minute' else b.until_at end
    returning hits into n;
    return to_jsonb(n<=(arg->>'max')::int);
  end if;
  if op='expire' then perform support_private.expire(); return answer; end if;
  perform pg_advisory_xact_lock(hashtextextended(principal,0));
  if rid is not null and op<>'finish' then
    select r.result into cached from support_private.requests r
      where r.principal=$2 and r.request_id=rid;
    if found then
      -- A lost provider/DB connection may have interrupted the second transaction.
      -- Only re-run classification while this exact turn is still pending.
      if op='send' and cached ? 'generate' and exists (
        select 1 from support_private.threads where id=(cached->>'thread')::uuid
        and owner_hash=principal and mode='ai' and pending=rid
        and updated_at>now()-interval '10 minutes'
      ) then
        return cached || jsonb_build_object('context',(
          select jsonb_agg(x.body order by x.seq) from (
            select seq,body from support_private.posts where thread=(cached->>'thread')::uuid
            and actor='customer' and body !~* 'ORD-' order by seq desc limit 6) x));
      end if;
      return cached - 'context' - 'generate';
    end if;
  end if;
  if op='checkout' then
    select * into product from public.accounts where id::text=arg->>'item' and lower(status)='available';
    if not found then return '{"error":"unavailable"}'; end if;
    insert into public.orders(order_id,customer_name,contact_info,item_id,game,price,payment_method,status,date_added)
      values('ORD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),arg->>'name',arg->>'contact',
      product.id,product.game,'₱'||product.price::text,arg->>'payment','Processing',current_date)
      returning * into ord;
    insert into support_private.receipts(order_pk,owner_hash) values(ord.id,principal);
    answer:=jsonb_build_object('code',ord.order_id);
  elsif op='history' then
    return coalesce((select jsonb_agg(x) from (
      select o.order_id,o.game,o.price,o.payment_method,o.status,o.item_id from public.orders o
      join support_private.receipts r on r.order_pk=o.id
      where r.owner_hash=principal and r.expires>now() order by r.expires desc limit 100
    ) x),'[]');
  elsif op='list' and staff then
    return coalesce((select jsonb_agg(x) from (
      select id,mode,updated_at from support_private.threads where mode<>'archived'
        and updated_at>now()-interval '10 minutes' order by updated_at desc limit 100
    ) x),'[]');
  else
    if staff then
      select * into t from support_private.threads where id=tid for update;
    else
      select * into t from support_private.threads where owner_hash=principal and mode<>'archived' for update;
    end if;
    if t.updated_at<=now()-interval '10 minutes' then
      update support_private.threads set mode='archived',pending=null,watch=null where id=t.id;
      t.mode:='archived';
    end if;
    if t.id is null or t.mode='archived' then
      if not staff and op in ('send','human') then
        insert into support_private.threads(owner_hash) values(principal) returning * into t;
      else return '{"mode":"archived","posts":[]}'; end if;
    end if;
    if op='read' then
      return jsonb_build_object('thread',t.id,'mode',t.mode,'posts',coalesce((select jsonb_agg(x order by x.seq)
        from (select seq,actor,body from support_private.posts where thread=t.id order by seq desc limit 100) x),'[]'));
    elsif op='finish' and not staff then
      if t.pending=rid and t.mode='ai' and t.id=tid then
        update support_private.threads set pending=null,mode=case when arg->>'handoff'='true' then 'human' else 'ai' end where id=t.id;
        insert into support_private.posts(thread,actor,body) values(t.id,'assistant',msg);
      end if;
      return answer;
    elsif op='archive' and staff then
      update support_private.threads set mode='archived',pending=null,watch=null where id=t.id;
      insert into support_private.posts(thread,actor,body) values(t.id,'system','Archived');
    elsif op='human' or (op='reply' and staff) then
      update support_private.threads set mode='human',pending=null,updated_at=now() where id=t.id;
      insert into support_private.posts(thread,actor,body) values(t.id,
        case when op='reply' then 'admin' else 'system' end,
        case when op='reply' then msg when staff then 'Support agent joined.' else 'Human support requested.' end);
    elsif op='send' and not staff then
      insert into support_private.posts(thread,actor,body) values(t.id,'customer',msg);
      update support_private.threads set updated_at=now(),pending=null where id=t.id;
      if arg ? 'code' then
        select o.* into ord from public.orders o join support_private.receipts r on o.id=r.order_pk
          where r.owner_hash=principal and r.expires>now() and o.order_id=arg->>'code'
          and o.status in ('Processing','Completed','Cancelled') for share of o;
        if found then
          update support_private.threads set watch=ord.id where id=t.id;
          insert into support_private.posts(thread,actor,body) values(t.id,'order',ord.order_id||' · '||ord.status);
        else
          insert into support_private.posts(thread,actor,body) values(t.id,'system',
            'Unable to verify this order. Use the checkout browser or ask an agent. / Hindi ma-verify ang order. Humingi ng tulong sa agent.');
        end if;
      elsif t.mode='ai' then
        update support_private.threads set pending=rid where id=t.id;
        answer:=jsonb_build_object('thread',t.id,'generate',true,'context',(
          select jsonb_agg(x.body order by x.seq) from (
            select seq,body from support_private.posts where thread=t.id and actor='customer'
            and body !~* 'ORD-' order by seq desc limit 6) x));
      end if;
    else raise exception 'Invalid support operation'; end if;
  end if;
  insert into support_private.requests values(principal,rid,answer-'context',now());
  return answer;
end $$;
revoke all on function public.support_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.support_action(text,text,jsonb) to service_role;
revoke all on all functions in schema support_private from public,anon,authenticated;
-- Supabase Cron is optional. Reads and writes also enforce the cutoff.
do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('kez-support-expire','* * * * *','select support_private.expire()');
  end if;
end $$;
commit;
