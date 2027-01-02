-- Preview only. Requires the regular quantity inventory and staff MFA schema.
begin;
create table stock_private.robux_quotes(
 product text primary key references stock_private.balance(product),
 units integer unique not null check(units in(100,200,300,400,500,600,700,800,900,1000,1500,2000,5000)),
 cost integer not null default 0 check(cost between 0 and 99999999),
 packs integer not null default 0 check(packs between 0 and 999999),
 expires timestamptz not null default now(),
 check(product='RBX-USER-'||units)
);
alter table stock_private.robux_quotes enable row level security;
revoke all on stock_private.robux_quotes from public,anon,authenticated;

do $$
declare n int; pid text;
begin
 foreach n in array array[100,200,300,400,500,600,700,800,900,1000,1500,2000,5000] loop
  pid:='RBX-USER-'||n;
  insert into public.accounts(id,game,account,listing_type,status,price,product_description)
  values(pid,'Robux Via Username',n||' Robux','Item','Available',n*0.55,'Enter your exact Roblox username. No password required.');
  insert into stock_private.balance(product,total,threshold,minutes) values(pid,0,2,5);
  insert into stock_private.robux_quotes(product,units) values(pid,n);
 end loop;
end $$;

create function stock_private.robux_profitable(c int,n int) returns boolean
language sql immutable strict set search_path='' as $$
 select c>0 and c+round(c*0.0333)<n*55
$$;

create function public.kez_robux_confirm(units integer,cents integer,available_packs integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pid text:='RBX-USER-'||units; b stock_private.balance; ok boolean; deadline timestamptz;
begin
 if public.staff_mfa_ok('store_admin') is not true then raise exception 'MFA staff required';end if;
 if cents is null or available_packs is null or cents not between 0 and 99999999 or available_packs not between 0 and 999999
 then raise exception 'Invalid supplier offer';end if;
 perform 1 from public.accounts where id=pid and game='Robux Via Username' and price=units*0.55 for update;
 if not found then raise exception 'Package mismatch';end if;
 select * into strict b from stock_private.balance where product=pid for update;
 ok:=stock_private.robux_profitable(cents,units) and available_packs>0;
 deadline:=clock_timestamp()+interval '5 minutes';
 update stock_private.robux_quotes set cost=cents,packs=case when ok then available_packs else 0 end,expires=deadline where product=pid;
 if not found then raise exception 'Unknown package';end if;
 perform stock_private.move(pid,'adjust',greatest(b.held,case when ok then available_packs else 0 end)-b.total,null,auth.uid()::text,'Supplier availability');
 return jsonb_build_object('open',ok and available_packs>b.held,'until',deadline);
end $$;
revoke all on function public.kez_robux_confirm(integer,integer,integer) from public,anon;
grant execute on function public.kez_robux_confirm(integer,integer,integer) to authenticated;

create function public.kez_robux_stock() returns table(product text,available int,ttl_ms int)
language sql security definer set search_path='' as $$
 select q.product,greatest(0,least(q.packs,b.total)-b.held),
 greatest(0,floor(extract(epoch from (q.expires-clock_timestamp()))*1000))::int
 from stock_private.robux_quotes q join stock_private.balance b using(product)
 join public.accounts a on a.id=q.product
 where a.game='Robux Via Username' and a.price=q.units*0.55 and a.status='Available'
 and q.expires>clock_timestamp() and stock_private.robux_profitable(q.cost,q.units)
$$;
revoke all on function public.kez_robux_stock() from public;
grant execute on function public.kez_robux_stock() to anon,authenticated;

-- Existing checkout locks the balance before inserting the order. Recheck under that same lock.
create function stock_private.robux_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare b stock_private.balance; q stock_private.robux_quotes;
begin
 select * into strict b from stock_private.balance where product=new.item_id for update;
 select * into strict q from stock_private.robux_quotes where product=b.product;
 if new.inventory_state is distinct from 'held' or new.game is distinct from 'Robux Via Username'
 or new.unit_price is distinct from q.units*0.55 or new.quantity is null or new.quantity<1
 or coalesce(new.customer_name,'') !~ '^[A-Za-z0-9_]{3,20}$'
 or q.expires<=clock_timestamp() or not stock_private.robux_profitable(q.cost,q.units)
 or new.quantity>least(q.packs,b.total)-b.held then raise exception 'Robux package unavailable';end if;
 return new;
end $$;
create trigger robux_checkout before insert on public.orders for each row
 when (new.item_id like 'RBX-USER-%' or new.game='Robux Via Username') execute function stock_private.robux_guard();

create function stock_private.robux_sale() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update stock_private.robux_quotes set packs=greatest(0,packs-new.units) where product=new.product;
 return new;
end $$;
create trigger robux_sale after insert on stock_private.moves for each row
 when (new.product like 'RBX-USER-%' and new.kind='sale') execute function stock_private.robux_sale();
commit;
