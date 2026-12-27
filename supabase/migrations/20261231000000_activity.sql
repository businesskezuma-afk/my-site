begin;
set local lock_timeout='5s';
alter table public.accounts add column if not exists listed_at timestamptz;
alter table public.accounts alter column listed_at set default now();
create schema activity_private;
revoke all on schema activity_private from public,anon,authenticated;
create table activity_private.events(
 id bigint generated always as identity primary key,
 owner_id uuid, staff boolean not null default false, kind text not null,
 reference text, event_key text unique not null, happened timestamptz not null default clock_timestamp(),
 check(staff or owner_id is not null));
create index personal_activity on activity_private.events(owner_id,id desc);
create table activity_private.seen(viewer uuid,event_id bigint references activity_private.events on delete cascade,primary key(viewer,event_id));
create table activity_private.notes(order_pk uuid primary key references public.orders,body text not null check(length(body)<=2000),author uuid not null,changed timestamptz not null default now());
alter table activity_private.events enable row level security;
alter table activity_private.seen enable row level security;
alter table activity_private.notes enable row level security;
create function activity_private.emit_event() returns trigger language plpgsql security definer set search_path='' as $$
declare person uuid; kind text; ref text; k text; for_staff boolean:=true; th integer;
begin
 if tg_table_name='receipts' then
  select order_id into ref from public.orders where id=new.order_pk;
  if new.owner_hash like 'customer:%' then person:=split_part(new.owner_hash,':',2)::uuid;end if;
  kind:='Order placed';k:='order:'||new.order_pk;
 elsif tg_table_name='orders' then
  select customer into person from mail_private.owners where order_pk=new.id;
  ref:=new.order_id;
  kind:=case when new.inventory_state='expired' then 'Reservation expired' when new.inventory_state='returned' then 'Stock returned' else 'Order '||lower(new.status) end;
  k:='status:'||new.id||':'||kind;
 elsif tg_table_name='owners' then
  person:=new.customer;select order_id into ref from public.orders where id=new.order_pk;
  kind:='Payment '||new.payment;k:='payment:'||new.order_pk||':'||new.payment;
 elsif tg_table_name='posts' then
  if new.actor='admin' then
   select split_part(owner_hash,':',2)::uuid into person from support_private.threads where id=new.thread and owner_hash like 'customer:%';
   for_staff:=false;kind:='Support reply';
  elsif new.actor='customer' then kind:='New support message';
  else return new;end if;
  k:='support:'||new.seq;
 elsif tg_table_name='moves' then
  begin perform realtime.send('{}'::jsonb,'refresh','kez-stock',false);exception when others then null;end;
  select threshold into th from stock_private.balance where product=new.product;
  ref:=new.product;
  if new.after_total=new.after_held and (new.before_total>new.before_held or new.kind='initial') then kind:='Sold out';
  elsif new.after_total>new.after_held and new.after_total-new.after_held<=th and (new.before_total-new.before_held>th or new.kind='initial') then kind:='Low stock';
  else return new;end if;
  k:='stock:'||new.id;
 end if;
 if person is not null then insert into activity_private.events(owner_id,kind,reference,event_key) values(person,kind,ref,k) on conflict do nothing;end if;
 if for_staff then insert into activity_private.events(staff,kind,reference,event_key) values(true,kind,ref,'staff:'||k) on conflict do nothing;end if;
 return new;
end $$;
create trigger activity_stock after insert on stock_private.moves for each row execute function activity_private.emit_event();
create trigger activity_checkout after insert on support_private.receipts for each row execute function activity_private.emit_event();
create trigger activity_payment after update of payment on mail_private.owners for each row when (new.payment is distinct from old.payment and new.payment is not null) execute function activity_private.emit_event();
create trigger activity_order after update on public.orders for each row when (new.status is distinct from old.status or (new.inventory_state='returned' and old.inventory_state is distinct from new.inventory_state)) execute function activity_private.emit_event();
create trigger activity_reply after insert on support_private.posts for each row execute function activity_private.emit_event();
create function public.kez_inbox(team boolean default false,mark bigint default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or team is null or (team and not public.is_store_admin()) then raise exception 'Access denied';end if;
 if mark is not null then
  insert into activity_private.seen select me,id from activity_private.events where staff=team and (team or owner_id=me) and (mark=0 or id=mark) on conflict do nothing;
 end if;
 return (with mine as (select e.id,e.kind,e.reference,e.happened,s.viewer is null as unread from activity_private.events e
 left join activity_private.seen s on s.viewer=me and s.event_id=e.id where e.staff=team and (team or e.owner_id=me))
 select jsonb_build_object('count',(select count(*) from mine where unread),'rows',coalesce((select jsonb_agg(x) from (select * from mine order by id desc limit 100)x),'[]'::jsonb)));
end $$;
create function public.kez_activity(code text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('label',kind,'time',happened) order by id),'[]'::jsonb) from activity_private.events
 where reference=code and ((staff and public.is_store_admin()) or (not staff and owner_id=auth.uid())) and kind not in ('Low stock','Sold out')
$$;
create function public.kez_notes(code text,note text default null) returns text language plpgsql security definer set search_path='' as $$
declare pk uuid;
begin
 if not public.is_store_admin() then raise exception 'Staff required';end if;
 select id into strict pk from public.orders where order_id=code;
 if note is not null then insert into activity_private.notes values(pk,note,auth.uid(),now())
 on conflict(order_pk) do update set body=excluded.body,author=excluded.author,changed=now();end if;
 return coalesce((select body from activity_private.notes where order_pk=pk),'');
end $$;
create function public.kez_store_metrics() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_store_admin() then raise exception 'Staff required';end if;
 return jsonb_build_object(
 'products',(select count(*) from public.accounts),
 'available',(select count(*) from public.accounts a left join stock_private.balance b on b.product=a.id where a.status='Available' and (lower(trim(a.listing_type)) is distinct from 'item' or b.total>b.held)),
 'units',(select coalesce(sum(total),0) from stock_private.balance),
 'low',(select count(*) from stock_private.balance b join public.accounts a on a.id=b.product where a.status='Available' and total-held between 1 and threshold),
 'sold_out',(select count(*) from stock_private.balance b join public.accounts a on a.id=b.product where a.status='Available' and total=held),
 'customers',(select count(*) from auth.users where deleted_at is null),
 'orders',(select count(*) from public.orders),
 'completed',(select count(*) from public.orders where status='Completed'),
 'cancelled',(select count(*) from public.orders where status='Cancelled'),
 'pending',(select count(*) from public.orders where status in ('Processing','Pending')),
 'support',(select count(*) from support_private.threads t where mode<>'archived' and t.updated_at>now()-interval '10 minutes' and (select actor from support_private.posts where thread=t.id order by seq desc limit 1)='customer'),
 'revenue',(select coalesce(sum(case when o.quantity is not null then o.quantity*o.unit_price when replace(o.price::text,',','')~'^₱?[0-9]+([.][0-9]+)?$' then replace(replace(o.price::text,',',''),'₱','')::numeric end),0)
 from public.orders o left join mail_private.owners m on m.order_pk=o.id where o.status<>'Cancelled' and (o.inventory_state='sold' or (o.inventory_state is null and m.payment='verified'))),
 'trend',(select coalesce(jsonb_agg(t),'[]'::jsonb) from (select o.date_added::date as day,count(*) as orders,
 coalesce(sum(case when o.quantity is not null then o.quantity*o.unit_price when replace(o.price::text,',','')~'^₱?[0-9]+([.][0-9]+)?$' then replace(replace(o.price::text,',',''),'₱','')::numeric end)
 filter(where o.status<>'Cancelled' and (o.inventory_state='sold' or (o.inventory_state is null and m.payment='verified'))),0) as sales
 from public.orders o left join mail_private.owners m on m.order_pk=o.id where o.date_added::date>=current_date-6 group by 1 order by 1)t));
end $$;
create function public.kez_customers(q text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_store_admin() or length(trim(q))<2 then raise exception 'Staff search required';end if;
 return (select coalesce(jsonb_agg(x),'[]'::jsonb) from (select left(u.raw_user_meta_data->>'full_name',80) as name,u.email,
 case when u.banned_until>now() then 'Restricted' when u.email_confirmed_at is null then 'Unconfirmed' else 'Verified' end as status,
 (select jsonb_agg(o.order_id order by o.date_added desc) from public.orders o join mail_private.owners m on m.order_pk=o.id where m.customer=u.id) as orders,
 (select count(*) from support_private.threads t where t.owner_hash='customer:'||u.id) as conversations
 from auth.users u where u.deleted_at is null and (strpos(lower(u.email),lower(trim(q)))>0 or strpos(lower(u.raw_user_meta_data->>'full_name'),lower(trim(q)))>0) order by u.email limit 25)x);
end $$;
revoke all on all functions in schema activity_private from public,anon,authenticated;
revoke all on function public.kez_customers(text),public.kez_store_metrics(),public.kez_activity(text),public.kez_inbox(boolean,bigint),public.kez_notes(text,text) from public,anon;
grant execute on function public.kez_customers(text),public.kez_store_metrics(),public.kez_activity(text),public.kez_inbox(boolean,bigint),public.kez_notes(text,text) to authenticated;
commit;
