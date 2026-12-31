begin;
create schema stock_private;
revoke all on schema stock_private from public,anon,authenticated;
alter table public.orders add column quantity integer check(quantity between 1 and 1000000),
 add column unit_price numeric check(unit_price>=0), add column reserved_until timestamptz,
 add column inventory_state text check(inventory_state in ('held','sold','released','expired','returned')),
 add column placed_at timestamptz;
create index stock_due on public.orders(reserved_until) where inventory_state='held';
create table stock_private.balance(
 product text primary key references public.accounts(id) on delete restrict,
 total integer not null check(total between 0 and 1000000),
 held integer not null default 0 check(held between 0 and total),
 threshold integer not null check(threshold between 0 and 1000000),
 minutes integer not null check(minutes between 5 and 1440), changed timestamptz default now() not null);
create table stock_private.moves(
 id bigint generated always as identity primary key, product text not null, kind text not null, units int not null,
 before_total int not null,after_total int not null,before_held int not null,after_held int not null,
 code text,actor text not null,reason text check(length(reason)<=240),at_time timestamptz default clock_timestamp(),
 unique(code,kind));
create index stock_history on stock_private.moves(product,id desc);
create table stock_private.attempts(owner_key text,request_id uuid,code text unique not null,primary key(owner_key,request_id));
alter table stock_private.balance enable row level security;
alter table stock_private.moves enable row level security;
alter table stock_private.attempts enable row level security;
create function stock_private.move(p text,k text,n int,c text,a text,r text default null)
returns void language plpgsql security definer set search_path='' as $$
declare b stock_private.balance; t int; h int;
begin
 select * into strict b from stock_private.balance where product=p for update;
 t:=b.total+case when k in ('initial','adjust','restock','return') then n when k='sale' then -n else 0 end;
 h:=b.held+case when k='reserve' then n when k in ('sale','release','expire') then -n else 0 end;
 update stock_private.balance set total=t,held=h,changed=clock_timestamp() where product=p;
 insert into stock_private.moves(product,kind,units,before_total,after_total,before_held,after_held,code,actor,reason)
 values(p,k,n,b.total,t,b.held,h,c,a,r);
end $$;
create function public.kez_stock_edit(p text,desired integer,warning integer,ttl integer,expected integer,reason text default '')
returns void language plpgsql security definer set search_path='' as $$
declare b stock_private.balance; k text;
begin
 if not public.is_store_admin() then raise exception 'Staff required'; end if;
 perform 1 from public.accounts where id=p and lower(trim(listing_type))='item' for update;
 if not found then raise exception 'Item required';end if;
 select * into b from stock_private.balance where product=p for update;
 if b.total is distinct from expected then raise exception 'Refresh before adjusting stock';end if;
 if b.total is null then
  insert into stock_private.balance(product,total,threshold,minutes) values(p,0,warning,ttl);
  k:='initial';
 else
  update stock_private.balance set threshold=warning,minutes=ttl where product=p;
  k:=case when desired>b.total then 'restock' else 'adjust' end;
 end if;
 perform stock_private.move(p,k,desired-coalesce(b.total,0),null,auth.uid()::text,reason);
end $$;
create function public.kez_stock_admin(p text default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_store_admin() then raise exception 'Staff required';end if;
 if p is null then return coalesce((select jsonb_agg(b) from stock_private.balance b),'[]');end if;
 return coalesce((select jsonb_agg(x) from (select * from stock_private.moves where product=p order by id desc limit 100)x),'[]');
end $$;
create function public.kez_stock() returns table(product text,available integer,low boolean,minutes integer)
language sql stable security definer set search_path='' as $$
 select b.product,b.total-b.held,b.total-b.held<=b.threshold,b.minutes from stock_private.balance b
 join public.accounts a on a.id=b.product where a.status='Available' and lower(trim(a.listing_type))='item';
$$;
create function stock_private.prevent_conversion() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if lower(trim(new.listing_type)) is distinct from 'item' and exists(select from stock_private.balance where product=old.id)
 then raise exception 'Archive a tracked item instead';end if;
 return new;
end $$;
create trigger tracked_type before update of listing_type on public.accounts for each row execute function stock_private.prevent_conversion();

-- Keep chat, verified receipts, authorization and non-item checkout intact.
alter function public.support_action(text,text,jsonb) rename to kez_original_action;
revoke all on function public.kez_original_action(text,text,jsonb) from public,anon,authenticated,service_role;
create function public.support_action(op text,principal text,arg jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.accounts; b stock_private.balance; o public.orders; rid uuid; n int; result jsonb; until_at timestamptz;
begin
 if op='history' then
  return coalesce((select jsonb_agg(x) from (select o1.order_id,o1.game,o1.price,o1.payment_method,o1.status,o1.item_id,
    o1.quantity,o1.unit_price,o1.inventory_state,o1.reserved_until,o1.date_added,o1.placed_at,m.payment
    from public.orders o1 join support_private.receipts r on r.order_pk=o1.id left join mail_private.owners m on m.order_pk=o1.id
    where r.owner_hash=principal and r.expires>now() order by o1.placed_at desc nulls last,o1.date_added desc limit 100)x),'[]');
 end if;
 if op<>'checkout' then return public.kez_original_action(op,principal,arg);end if;
 rid:=(arg->>'request')::uuid;
 if rid is null or principal is null then raise exception 'Request required';end if;
 perform pg_advisory_xact_lock(hashtextextended(principal,0));
 select ord.* into o from public.orders ord join stock_private.attempts t on t.code=ord.order_id where t.owner_key=principal and t.request_id=rid;
 if found then return jsonb_build_object('code',o.order_id,'quantity',o.quantity,'total',o.price,'expires',o.reserved_until,'state',o.inventory_state);end if;
 select r.result into result from support_private.requests r where r.principal=$2 and r.request_id=rid;
 if found then return result;end if;
 select * into a from public.accounts where id=arg->>'item' and status='Available' for share;
 if not found then return '{"error":"unavailable"}'; end if;
 if lower(trim(a.listing_type)) is distinct from 'item' then
   if coalesce(arg->>'quantity','1')<>'1' then return '{"error":"quantity"}';end if;
   return public.kez_original_action(op,principal,arg);
 end if;
 if coalesce(arg->>'quantity','')!~'^[1-9][0-9]{0,6}$' or a.price is null or a.price<0 or a.price::text in ('NaN','Infinity')
    or (arg->>'unitPrice')::numeric is distinct from a.price or coalesce(arg->>'payment','') not in ('GCash','MariBank')
    or arg ? 'discount' then return '{"error":"invalid"}';end if;
 n:=(arg->>'quantity')::integer;
 if (select count(*) from public.orders z join support_private.receipts r on r.order_pk=z.id
     where r.owner_hash=principal and z.inventory_state='held')>=3 then return '{"error":"limit"}';end if;
 select * into b from stock_private.balance where product=a.id for update;
 if not found or n>b.total-b.held then return '{"error":"unavailable"}';end if;
 until_at:=clock_timestamp()+make_interval(mins=>b.minutes);
 insert into public.orders(order_id,customer_name,contact_info,item_id,game,price,payment_method,status,date_added,
   quantity,unit_price,reserved_until,inventory_state,placed_at)
 values('ORD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),arg->>'name',arg->>'contact',a.id,a.game,
   '₱'||(a.price*n)::text,arg->>'payment','Processing',current_date,n,a.price,until_at,'held',clock_timestamp()) returning * into o;
 perform stock_private.move(a.id,'reserve',n,o.order_id,'checkout');
 insert into support_private.receipts(order_pk,owner_hash) values(o.id,principal);
 insert into stock_private.attempts values(principal,rid,o.order_id);
 return jsonb_build_object('code',o.order_id,'total',o.price,'quantity',n,'expires',until_at,'state','held');
end $$;
create function stock_private.transition() returns trigger language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 if old.inventory_state is null or new.status=old.status then return new; end if;
 if old.status<>'Processing' or new.status is null then raise exception 'Final order';end if;
 if new.status='Cancelled' and old.inventory_state='held' then
  new.inventory_state:=case when old.reserved_until<=clock_timestamp() then 'expired' else 'released' end;
  actor:=case when new.inventory_state='expired' then 'timer' else auth.uid()::text end;
  perform stock_private.move(old.item_id,case when new.inventory_state='expired' then 'expire' else 'release' end,old.quantity,old.order_id,actor);
 elsif new.status<>'Completed' or old.inventory_state<>'sold' then raise exception 'Verify payment before completion'; end if;
 return new;
end $$;
create trigger inventory_transition before update of status on public.orders for each row execute function stock_private.transition();

alter function public.kez_payment(text,text) rename to kez_original_payment;
revoke all on function public.kez_original_payment(text,text) from public,anon,authenticated,service_role;
create function public.kez_payment(code text,action text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into strict o from public.orders where order_id=code for update;
 if o.inventory_state is null then perform public.kez_original_payment(code,action);return;end if;
 if action='verified' and public.is_store_admin() and o.inventory_state='sold' then return;end if;
 if o.inventory_state<>'held' or o.reserved_until<=clock_timestamp() then raise exception 'Reservation unavailable';end if;
 if action='verified' and public.is_store_admin() then
   if exists(select from mail_private.owners where order_pk=o.id) then perform public.kez_original_payment(code,action);end if;
   perform stock_private.move(o.item_id,'sale',o.quantity,code,auth.uid()::text);
   update public.orders set inventory_state='sold' where id=o.id;
 elsif action='submitted' then
   if exists(select from mail_private.owners where order_pk=o.id and customer=auth.uid() and payment='submitted') then return;end if;
   perform public.kez_original_payment(code,action);
 else raise exception 'Action unavailable'; end if;
end $$;
create function public.kez_stock_return(code text,reason text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 if not public.is_store_admin() or nullif(trim(reason),'') is null then raise exception 'Staff and reason required';end if;
 select * into strict o from public.orders where order_id=code for update;
 if o.inventory_state='returned' then return;end if;
 if o.inventory_state is distinct from 'sold' then raise exception 'No sale';end if;
 perform stock_private.move(o.item_id,'return',o.quantity,code,auth.uid()::text,reason);
 update public.orders set inventory_state='returned' where id=o.id;
end $$;
create function public.kez_stock_expire() returns integer language plpgsql security definer set search_path='' as $$
declare n int;
begin
 with due as (select id from public.orders where inventory_state='held' and reserved_until<=clock_timestamp()
 order by reserved_until limit 100 for update skip locked)
 update public.orders set status='Cancelled' where id in(select id from due);
 get diagnostics n=row_count;return n;
end $$;
revoke all on all functions in schema stock_private from public,anon,authenticated,service_role;
revoke all on function public.support_action(text,text,jsonb),public.kez_stock_expire() from public,anon,authenticated;
grant execute on function public.support_action(text,text,jsonb),public.kez_stock_expire() to service_role;
revoke all on function public.kez_payment(text,text),public.kez_stock_return(text,text),public.kez_stock_edit(text,integer,integer,integer,integer,text),public.kez_stock_admin(text) from public,anon;
grant execute on function public.kez_payment(text,text),public.kez_stock_return(text,text),public.kez_stock_edit(text,integer,integer,integer,integer,text),public.kez_stock_admin(text) to authenticated;
revoke all on function public.kez_stock() from public;
grant execute on function public.kez_stock() to anon,authenticated;
do $$ begin
 if exists(select from pg_extension where extname='pg_cron') then
  perform cron.schedule('kez-stock-expiry','* * * * *','select public.kez_stock_expire()');
 else raise notice 'Schedule public.kez_stock_expire() every minute before opening checkout'; end if;
end $$;
-- Staff write and initial stock are committed together. Only allow known catalog columns.
create function public.kez_save_item(listing jsonb,editing boolean,desired integer,warning integer,ttl integer,expected integer,reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare cols text; vals text; pid text:=listing->>'id';
begin
 if not public.is_store_admin() or listing->>'listing_type' is distinct from 'Item' or nullif(trim(pid),'') is null
 or nullif(trim(listing->>'account'),'') is null or length(pid)>128 or length(listing->>'product_description')>12000
 or coalesce(listing->>'price','')!~'^[0-9]+([.][0-9]{1,2})?$' or coalesce(listing->>'status','') not in ('Available','Hidden')
 then raise exception 'Invalid Item';end if;
 select string_agg(quote_ident(attname),',' order by attnum),string_agg('x.'||quote_ident(attname),',' order by attnum)
 into cols,vals from pg_attribute where attrelid='public.accounts'::regclass and attnum>0 and not attisdropped
 and listing ? attname::text and attname=any(string_to_array('id,game,account,listing_type,status,price,old_price,featured,product_description,image_url,level,bounty,fruit,fighting_style,race,money,money_per_second,speed,steals,rebirth,admin_panel,mc_access,mc_platform,mc_rank,mc_capes',','));
 if editing then
  execute format('update public.accounts set (%s)=(select %s from jsonb_populate_record(null::public.accounts,$1) x) where id=$2 returning id',cols,vals) into strict pid using listing,pid;
 else
  execute format('insert into public.accounts(%s) select %s from jsonb_populate_record(null::public.accounts,$1) x',cols,vals) using listing;
 end if;
 perform public.kez_stock_edit(pid,desired,warning,ttl,expected,reason);
end $$;
revoke all on function public.kez_save_item(jsonb,boolean,integer,integer,integer,integer,text) from public,anon;
grant execute on function public.kez_save_item(jsonb,boolean,integer,integer,integer,integer,text) to authenticated;
commit;
