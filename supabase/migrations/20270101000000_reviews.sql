begin;
set local lock_timeout='5s';
create unique index if not exists kez_setting_key on public.settings(key);
alter table public.vouches add column verified_order uuid references public.orders(id),
 add column staff_response text check(length(staff_response)<=1200),
 add column proof_hidden boolean not null default true, add column archived_at timestamptz;
create unique index one_review_per_order on public.vouches(verified_order) where verified_order is not null;
create table activity_private.moderation(
 id bigint generated always as identity primary key,review_id text,staff_id uuid not null,
 action text not null,reason text,at_time timestamptz default clock_timestamp());
alter table activity_private.moderation enable row level security;
-- Revoke column grants as well as table grants. Older submissions are retained.
revoke all privileges on public.vouches from public,anon,authenticated;
do $$declare cols text;begin
 select string_agg(quote_ident(column_name),',') into cols from information_schema.columns where table_schema='public' and table_name='vouches';
 execute format('revoke all privileges (%s) on public.vouches from public,anon,authenticated',cols);
end $$;
drop policy if exists pending on public.vouches;
drop policy if exists approved on public.vouches;
-- Only staff have direct read access. Published cards go through the projection below.
grant select(id,customer_name,game,rating,feedback,status,date_added,image_url,staff_response,archived_at,proof_hidden) on public.vouches to authenticated;
create function public.kez_reviews() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(card order by card.date_added desc nulls last,card.id desc),'[]'::jsonb) from (
 select v.id,case when nullif(btrim(v.customer_name),'') is null then 'Customer' else left(btrim(v.customer_name),1)||'•••' end as customer_name,
 v.game,v.item_id,v.rating,v.feedback,v.price,v.date_added,v.staff_response,
 case when not v.proof_hidden and v.image_url like 'https://%/storage/v1/object/public/images/%' then v.image_url end as image_url,
 coalesce(o.status='Completed' and o.inventory_state is distinct from 'returned',false) as verified
 from public.vouches v left join public.orders o on o.id=v.verified_order
 where v.status='Approved' and v.archived_at is null
 )card
$$;
create function public.kez_moderate(review text,decision text,detail text default '') returns void language plpgsql security definer set search_path='' as $$
declare v public.vouches;
begin
 if not public.is_store_admin() or decision is null or decision not in ('approve','reject','archive','respond','hide-image','show-image','restore') or length(detail)>1200 then raise exception 'Action unavailable';end if;
 select * into strict v from public.vouches where id::text=review for update;
 if decision in ('reject','archive','hide-image','show-image') and nullif(trim(detail),'') is null then raise exception 'Reason required';end if;
 if decision='respond' then update public.vouches set staff_response=nullif(trim(detail),'') where id=v.id;
 elsif decision='show-image' then update public.vouches set proof_hidden=false where id=v.id;
 elsif decision='hide-image' then update public.vouches set proof_hidden=true where id=v.id;
 elsif decision in ('archive','reject') then update public.vouches set archived_at=now() where id=v.id;
 elsif decision='restore' then update public.vouches set archived_at=null where id=v.id;
 elsif decision='approve' and v.archived_at is null then update public.vouches set status='Approved' where id=v.id;
 else raise exception 'Action unavailable';end if;
 insert into activity_private.moderation(review_id,staff_id,action,reason) values(review,auth.uid(),decision,detail);
end $$;
alter function public.support_action(text,text,jsonb) rename to kez_before_reviews;
revoke all on function public.kez_before_reviews(text,text,jsonb) from public,anon,authenticated,service_role;
create function public.support_action(op text,principal text,arg jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 if op='review' then
  if coalesce(arg->>'rating','')!~'^[1-5]$' or coalesce(length(trim(arg->>'name')),0) not between 1 and 70
   or coalesce(length(trim(arg->>'feedback')),0) not between 1 and 2000 then return '{"error":"invalid"}';end if;
  select a.* into o from public.orders a join support_private.receipts r on r.order_pk=a.id
   where a.order_id=arg->>'code' and r.owner_hash=principal and r.expires>now() and a.status='Completed'
   and a.inventory_state is distinct from 'returned' for update of a;
  if not found or exists(select from public.vouches where order_code=o.order_id or verified_order=o.id) then return '{"error":"ineligible"}';end if;
  insert into public.vouches(verified_order,order_code,customer_name,rating,feedback,game,item_id,status,date_added,price)
   values(o.id,o.order_id,trim(arg->>'name'),(arg->>'rating')::integer,trim(arg->>'feedback'),o.game,o.item_id,'Pending',current_date,
   case when replace(o.price::text,',','')~'^₱?[0-9]+([.][0-9]+)?$' then replace(replace(o.price::text,',',''),'₱','')::numeric end);
  return '{"ok":true}';
 end if;
 if principal like 'staff:%' and op='list' then
  return coalesce((select jsonb_agg(x) from (select t.id,case when t.updated_at<=now()-interval '10 minutes' then 'archived' else t.mode end as mode,
    t.updated_at,coalesce((select actor='customer' from support_private.posts where thread=t.id order by seq desc limit 1),false) as waiting
    from support_private.threads t order by t.updated_at desc limit 100)x),'[]');
 end if;
 if principal like 'staff:%' and op='read' and exists(select from support_private.threads where id=(arg->>'thread')::uuid and (mode='archived' or updated_at<=now()-interval '10 minutes')) then
  return jsonb_build_object('thread',arg->>'thread','mode','archived','posts',coalesce((select jsonb_agg(x order by seq) from
   (select seq,actor,body from support_private.posts where thread=(arg->>'thread')::uuid order by seq desc limit 100)x),'[]'::jsonb));
 end if;
 if op='checkout' and exists(select from public.settings where key='shop_status' and lower(value) in ('offline','offline & ready'))
 and not exists(select from stock_private.attempts t where t.owner_key=principal and t.request_id=(arg->>'request')::uuid)
 and not exists(select from support_private.requests r where r.principal=$2 and r.request_id=(arg->>'request')::uuid) then return '{"error":"offline"}';end if;
 return public.kez_before_reviews(op,principal,arg);
end $$;
revoke all on function public.kez_reviews() from public;
grant execute on function public.kez_reviews() to anon,authenticated;
revoke all on function public.kez_moderate(text,text,text) from public,anon;
grant execute on function public.kez_moderate(text,text,text) to authenticated;
revoke all on function public.support_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.support_action(text,text,jsonb) to service_role;
commit;
