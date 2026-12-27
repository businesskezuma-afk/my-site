-- Only after sandbox/catalog.sql, in the isolated inventory lab.
begin;
alter table inventory_lab.reservations add column reported_at timestamptz, add column verified_at timestamptz, add column checked_by uuid;
create or replace view inventory_lab.balances as
select s.*,sum(coalesce(r.qty,0)) reserved,s.units-sum(coalesce(r.qty,0)) available from inventory_lab.skus s left join inventory_lab.reservations r on r.sku=s.id and not r.cancelled and r.verified_at is null and r.deadline>statement_timestamp() group by s.id;
alter function public.kez_lab_catalog(text,uuid,text,uuid,int,int) rename to kez_lab_base;
revoke all on function public.kez_lab_base(text,uuid,text,uuid,int,int) from public,anon,authenticated;
create function public.kez_lab_catalog(action text,token uuid default null,sku_id text default null,rid_in uuid default null,qty int default null,expected int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare h inventory_lab.reservations; result jsonb;
begin
 if action in ('queue','verify','reject') then
   perform public.kez_lab_staff('list');
   if action='queue' then
     return coalesce((select jsonb_agg(jsonb_build_object('id',r.rid,'sku',r.sku,'qty',r.qty,'total',r.qty::bigint*s.price,'reported',r.reported_at is not null) order by r.deadline)
     from inventory_lab.reservations r join inventory_lab.skus s on s.id=r.sku where not r.cancelled and r.verified_at is null and r.deadline>clock_timestamp()),'[]');
   end if;
   perform 1 from inventory_lab.skus where id=sku_id for update;
   select * into strict h from inventory_lab.reservations where rid=rid_in and sku=sku_id for update;
   if action='verify' and h.verified_at is not null then return '"verified"';end if;
   if h.verified_at is not null or h.cancelled or h.deadline<=clock_timestamp() then raise exception 'Inactive';end if;
   if action='verify' then
     if h.reported_at is null then raise exception 'No report';end if;
     update inventory_lab.skus set units=units-h.qty where id=sku_id;
     update inventory_lab.reservations set verified_at=clock_timestamp(),checked_by=auth.uid() where rid=rid_in;
     return '"verified"';
   end if;
   update inventory_lab.reservations set cancelled=true,checked_by=auth.uid() where rid=rid_in;
   return '"cancelled"';
 end if;
 if action in ('cancel','report') then
   perform 1 from inventory_lab.skus where id=sku_id for update;
   select * into strict h from inventory_lab.reservations where rid=rid_in and sku=sku_id for update;
   if h.verified_at is not null then action:='stock';end if;
   if action='report' then
     update inventory_lab.reservations set reported_at=coalesce(reported_at,clock_timestamp()) where rid=rid_in and not cancelled and deadline>clock_timestamp();
     action:='stock';
   end if;
 end if;
 result:=public.kez_lab_base(action,token,sku_id,rid_in,qty,expected);
 if rid_in is not null then
   select * into h from inventory_lab.reservations where rid=rid_in;
   if h.verified_at is not null then result:=result||'{"state":"verified"}'::jsonb;
   elsif h.reported_at is not null and result->>'state'='held' then result:=result||'{"state":"submitted"}'::jsonb;end if;
 end if;
 return result;
end $$;
revoke all on function public.kez_lab_catalog(text,uuid,text,uuid,int,int) from public;
grant execute on function public.kez_lab_catalog(text,uuid,text,uuid,int,int) to anon,authenticated;
commit;
