-- Sandbox only, after staff.sql. Expiry is derived from the database clock, even with no active clients.
begin;
create table inventory_lab.skus(id text primary key,title text not null,price int not null check(price between 1 and 100000),units int not null check(units between 0 and 1000000));
insert into inventory_lab.skus values ('LAB-ITEM','Sandbox fruit',30,12),('LAB-GEM','Sandbox gem',45,20),('LAB-KEY','Sandbox key',10,50);
create table inventory_lab.reservations(rid uuid primary key,sku text references inventory_lab.skus not null,qty int not null check(qty>0),deadline timestamptz default clock_timestamp()+interval '45 seconds',cancelled boolean default false);
alter table inventory_lab.skus enable row level security;
alter table inventory_lab.reservations enable row level security;
create view inventory_lab.balances as
select s.*,sum(coalesce(r.qty,0)) reserved,s.units-sum(coalesce(r.qty,0)) available from inventory_lab.skus s left join inventory_lab.reservations r on r.sku=s.id and not r.cancelled and r.deadline>statement_timestamp() group by s.id;
revoke all on inventory_lab.skus,inventory_lab.reservations,inventory_lab.balances from public,anon,authenticated;
create function public.kez_lab_catalog(action text,token uuid default null,sku_id text default null,rid_in uuid default null,qty int default null,expected int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b inventory_lab.balances; h inventory_lab.reservations; img uuid; problem text;
begin
 if action in ('admin','save') then perform public.kez_lab_staff('list');
 else
 select published into img from inventory_lab.product where ticket=token and expires>now();
 if not found or action not in ('stock','checkout','cancel') then raise exception 'Denied';end if;
 end if;
 if action in ('save','checkout','cancel') then
 perform 1 from inventory_lab.skus where id=sku_id for update;
 select * into strict b from inventory_lab.balances where id=sku_id;
 end if;
 select * into h from inventory_lab.reservations where rid=rid_in;
 if found and (h.sku is distinct from sku_id or (action='checkout' and h.qty is distinct from qty)) then raise exception 'Mismatch';end if;
 if action='save' then
 if expected is distinct from b.units then problem:='Stock changed. Refresh first.';
 elsif qty<b.reserved then problem:='Cannot reduce below reserved units.';
 else update inventory_lab.skus set units=qty where id=sku_id;end if;
 elsif action='checkout' and h.rid is null then
 if qty>b.available then return '{"error":"unavailable"}';end if;
 insert into inventory_lab.reservations(rid,sku,qty) values(rid_in,sku_id,qty) returning * into h;
 elsif action='cancel' and h.deadline>clock_timestamp() then
 update inventory_lab.reservations set cancelled=true where rid=rid_in returning * into h;
 end if;
 select * into b from inventory_lab.balances where id=sku_id;
 return jsonb_build_object('items',(select jsonb_agg(to_jsonb(x) order by id desc) from inventory_lab.balances x),'image',img,'problem',problem,'available',b.available,'code',h.rid,'quantity',h.qty,'total',h.qty::bigint*b.price,'expires',h.deadline,'state',case when h.cancelled then 'cancelled' when h.deadline<=statement_timestamp() then 'expired' else 'held' end);
end $$;
revoke all on function public.kez_lab_catalog(text,uuid,text,uuid,int,int) from public;
grant execute on function public.kez_lab_catalog(text,uuid,text,uuid,int,int) to anon,authenticated;
commit;
