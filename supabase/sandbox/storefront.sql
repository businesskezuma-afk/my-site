-- Sandbox only, after inventory.sql. No access to shared storefront tables.
begin;
set local lock_timeout='3s';
alter table inventory_lab.product add column uploader uuid default gen_random_uuid(),
 add column published uuid, add column attempts int not null default 0;
create function public.kez_lab_store(token uuid, action text, rid uuid default null,
 qty integer default null, upload_code uuid default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p inventory_lab.product; r jsonb; h inventory_lab.holds;
begin
 select * into p from inventory_lab.product where id=1 and ticket=token and expires>clock_timestamp() for update;
 if not found then raise exception 'Lab access denied';end if;
 if action in ('prepare','publish') then
  if upload_code is null or upload_code is distinct from p.uploader then raise exception 'Upload denied';end if;
  if action='prepare' then
   if p.attempts>=12 then raise exception 'Upload limit';end if;
   update inventory_lab.product set object_key=gen_random_uuid(),attempts=attempts+1 where id=1 returning * into p;
   return jsonb_build_object('key',p.object_key);
  end if;
  if rid is distinct from p.object_key or not exists(select from storage.objects where bucket_id='kez-inventory-lab' and name=rid::text||'.webp')
    then raise exception 'Upload unavailable';end if;
  update inventory_lab.product set published=rid where id=1 returning * into p;
 elsif action is null or action not in ('stock','checkout','cancel') then raise exception 'Invalid operation';
 end if;
 if action='checkout' and (qty is null or qty not between 1 and 5 or rid is null) then raise exception 'Invalid quantity';end if;
 if action='checkout' and exists(select from inventory_lab.holds where request_id=rid and quantity<>qty) then raise exception 'Request mismatch';end if;
 r:=public.kez_lab_run(token,case when action='publish' then 'stock' else action end,rid,qty);
 select * into h from inventory_lab.holds where request_id=rid;
 return (r-'path')||jsonb_build_object('image',p.published,'expires',h.deadline,'quantity',h.quantity);
end $$;
revoke all on function public.kez_lab_store(uuid,text,uuid,integer,uuid) from public,authenticated;
grant execute on function public.kez_lab_store(uuid,text,uuid,integer,uuid) to anon;
commit;
select 'store-ready' as setup;
