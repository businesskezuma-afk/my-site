-- Only for the existing email sandbox. Do not apply as a production migration.
begin;
set local lock_timeout='3s';
create schema inventory_lab;
revoke all on schema inventory_lab from public,anon,authenticated;
create table inventory_lab.product(
 id int primary key check(id=1), units int not null check(units>=0),
 ticket uuid default gen_random_uuid(),object_key uuid default gen_random_uuid(),
 expires timestamptz default now()+interval '2 hours');
insert into inventory_lab.product(id,units) values(1,5);
create table inventory_lab.holds(
 request_id uuid primary key, quantity int not null check(quantity between 1 and 5),
 status text default 'held', deadline timestamptz default clock_timestamp()+interval '45 seconds');
alter table inventory_lab.product enable row level security;
alter table inventory_lab.holds enable row level security;
create function public.kez_lab_run(token uuid, action text, rid uuid, qty int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p inventory_lab.product; h inventory_lab.holds; available int;
begin
 select * into p from inventory_lab.product where ticket=token and expires>clock_timestamp() for update;
 if not found then raise exception 'Lab access denied';end if;
 update inventory_lab.holds set status='expired' where status='held' and deadline<=clock_timestamp();
 select p.units-coalesce(sum(quantity),0) into available from inventory_lab.holds where status='held';
 select * into h from inventory_lab.holds where request_id=rid;
 if action='checkout' and h.request_id is null then
  if qty is null or qty<1 or qty>available then return jsonb_build_object('error','unavailable','available',available);end if;
  if (select count(*) from inventory_lab.holds)>=50 then raise exception 'Test limit';end if;
  insert into inventory_lab.holds(request_id,quantity) values(rid,qty) returning * into h;
  available:=available-qty;
 elsif action='cancel' and h.status='held' then
  update inventory_lab.holds set status='cancelled' where request_id=rid returning * into h;
  available:=available+h.quantity;
 end if;
 return jsonb_build_object('code',h.request_id,'state',h.status,'total',h.quantity*30,'available',available,'path',p.object_key::text||'.webp');
end $$;
revoke all on function public.kez_lab_run(uuid,text,uuid,int) from public,authenticated;
grant execute on function public.kez_lab_run(uuid,text,uuid,int) to anon;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('kez-inventory-lab','kez-inventory-lab',true,524288,array['image/webp']);
create function public.kez_lab_path(path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from inventory_lab.product where object_key::text||'.webp'=path and expires>now())
$$;
revoke all on function public.kez_lab_path(text) from public;
grant execute on function public.kez_lab_path(text) to anon,authenticated;
create policy lab_insert on storage.objects for insert to anon with check(bucket_id='kez-inventory-lab' and public.kez_lab_path(name));
create policy lab_guard on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id<>'kez-inventory-lab' or public.kez_lab_path(name));
create policy lab_immutable on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'kez-inventory-lab') with check(bucket_id<>'kez-inventory-lab');
create policy lab_keep on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'kez-inventory-lab');
commit;
select 'lab-ready' as setup;
