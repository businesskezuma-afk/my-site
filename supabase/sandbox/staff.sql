-- Sandbox only. Use a confirmed synthetic user, never grant shared marketplace roles.
begin;
create table inventory_lab.staff(uid uuid primary key, until_at timestamptz not null);
create table inventory_lab.listings(id text primary key, item jsonb not null);
revoke all on inventory_lab.staff,inventory_lab.listings from public,anon,authenticated;
alter table inventory_lab.staff enable row level security;
alter table inventory_lab.listings enable row level security;
create function public.kez_lab_staff(op text, entry jsonb default '{}', original text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k uuid; ident text:=entry->>'id'; img text:=entry->>'image_url';
begin
 if not exists(select from inventory_lab.staff s join auth.users u on u.id=s.uid
   where s.uid=auth.uid() and u.email_confirmed_at is not null and s.until_at>now()
   and u.deleted_at is null and coalesce(u.banned_until,now())<=now())
   or not exists(select from inventory_lab.product where id=1 and expires>now())
 then raise exception 'Staff access denied';end if;
 if op='list' then
   return coalesce((select jsonb_agg(item order by id) from inventory_lab.listings),'[]');
 elsif op='prepare' then
   update inventory_lab.product set attempts=attempts+1,object_key=gen_random_uuid()
   where id=1 and attempts<12 returning object_key into k;
   if not found then raise exception 'Upload limit'; end if;
   return jsonb_build_object('key',k);
 elsif op in ('add','edit') then
   if (ident ~ '^[a-zA-Z0-9_-]{1,40}$' and entry->>'listing_type'='Account'
    and jsonb_typeof(entry->'price')='number' and (entry->>'price')::numeric between 1 and 100000
    and length(entry::text)<16000 and entry->>'status'='Available') is not true
   then raise exception 'Invalid listing';end if;
   if coalesce(img,'')<>'' and not exists(select from storage.objects where bucket_id='kez-inventory-lab'
     and img='https://hbldnqkdsigpidachkps.supabase.co/storage/v1/object/public/kez-inventory-lab/'||name)
   then raise exception 'Invalid image';end if;
   if op='add' then insert into inventory_lab.listings values(ident,entry);
   else update inventory_lab.listings set id=ident,item=entry where id=original;end if;
 elsif op='status' and entry->>'status' in ('Hidden','Sold','Available') then
   update inventory_lab.listings set item=jsonb_set(item,'{status}',entry->'status') where id=original;
 elsif op='remove' then delete from inventory_lab.listings where id=original;
 else raise exception 'Unknown operation';end if;
 if not found then raise exception 'Listing missing';end if;
 return 'true';
end $$;
revoke all on function public.kez_lab_staff(text,jsonb,text) from public,anon;
grant execute on function public.kez_lab_staff(text,jsonb,text) to authenticated;
update inventory_lab.product set uploader=null where id=1;
commit;
