-- Match the exact names sent by the admin form and read by the catalog.
begin;
set local lock_timeout='5s';
alter table public.accounts
 add column if not exists "level" text,
 add column if not exists "bounty" text,
 add column if not exists "fruit" text,
 add column if not exists "fightingStyle" text,
 add column if not exists "race" text,
 add column if not exists "permanentFruit" text,
 add column if not exists "gamepass" text,
 add column if not exists "money" text,
 add column if not exists "moneyPerSecond" text,
 add column if not exists "speed" text,
 add column if not exists "steals" text,
 add column if not exists "rebirth" text,
 add column if not exists "adminpanel" text,
 add column if not exists "mcAccess" text,
 add column if not exists "mcPlatform" text,
 add column if not exists "mcRank" text,
 add column if not exists "mcCapes" text,
 add column if not exists "dgPlatform" text,
 add column if not exists "dgInclusions" text;
-- Keep pre-existing values, including intentional empty strings.
do $aliases$
declare a record;
begin
 for a in select * from (values
  ('fightingStyle','fighting_style'),('fightingStyle','fightingstyle'),
  ('moneyPerSecond','money_per_second'),('moneyPerSecond','moneypersecond'),
  ('permanentFruit','permanentfruit'),('adminpanel','adminPanel'),('adminpanel','admin_panel'),
  ('mcAccess','mc_access'),('mcPlatform','mc_platform'),('mcRank','mc_rank'),('mcCapes','mc_capes'),
  ('dgPlatform','dg_platform'),('dgInclusions','dg_inclusions')
 ) as names(dest,src) loop
   if exists(select from pg_attribute where attrelid='public.accounts'::regclass and attname=a.src and not attisdropped) then
     execute format('update public.accounts set %1$I=%2$I::text where %1$I is null and %2$I is not null',a.dest,a.src);
   end if;
 end loop;
end $aliases$;
create or replace function public.kez_save_item(listing jsonb,editing boolean,desired integer,warning integer,ttl integer,expected integer,reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare cols text; vals text; pid text:=listing->>'id';
begin
 if not public.is_store_admin() or listing->>'listing_type' is distinct from 'Item' or nullif(trim(pid),'') is null
 or nullif(trim(listing->>'account'),'') is null or length(pid)>128 or length(listing->>'product_description')>12000
 or coalesce(listing->>'price','')!~'^[0-9]+([.][0-9]{1,2})?$' or coalesce(listing->>'status','') not in ('Available','Hidden')
 then raise exception 'Invalid Item';end if;
 select string_agg(quote_ident(attname),',' order by attnum),string_agg('x.'||quote_ident(attname),',' order by attnum)
 into cols,vals from pg_attribute where attrelid='public.accounts'::regclass and attnum>0 and not attisdropped
 and listing ? attname::text and attname=any(string_to_array('id,game,account,listing_type,status,price,old_price,featured,product_description,image_url,level,bounty,fruit,fightingStyle,race,permanentFruit,gamepass,money,moneyPerSecond,speed,steals,rebirth,adminpanel,mcAccess,mcPlatform,mcRank,mcCapes,dgPlatform,dgInclusions',','));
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
