-- Only for the existing stock sandbox, which has no activity or moderation schema.
begin;
set local lock_timeout='5s';
do $$begin if to_regclass('inventory_lab.skus') is null or to_regclass('stock_private.balance') is null or to_regnamespace('activity_private') is not null then raise exception 'Wrong sandbox baseline'; end if; end$$;
create schema activity_private;
revoke all on schema activity_private from public,anon,authenticated;
-- Only storefront-safe fields are exposed. Keep each prior revision for staff audit.
create table activity_private.controls(
 revision bigint generated always as identity primary key,
 changed_at timestamptz not null default clock_timestamp(),staff uuid,
 notice text not null check(length(notice)<=160),
 contact text not null check(contact ~ '^[A-Za-z0-9.]{3,64}$' and contact !~ '^\.' and contact !~ '\.$' and contact !~ '\.\.'),
 gcash boolean not null,bank boolean not null,check(gcash or bank),
 warning integer not null check(warning between 0 and 1000000),
 minutes integer not null check(minutes between 5 and 1440));
alter table activity_private.controls enable row level security;
insert into activity_private.controls(notice,contact,gcash,bank,warning,minutes)
 values('Check current availability before ordering.','mark.bnsacc1',true,true,3,15);
create function public.kez_controls() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('revision',revision,'notice',notice,'contact',contact,'gcash',gcash,'bank',bank,'warning',warning,'minutes',minutes)
 from activity_private.controls order by revision desc limit 1
$$;
revoke all on function public.kez_controls() from public,anon,authenticated;
grant execute on function public.kez_controls() to anon,authenticated;
alter table public.vouches add column verified_order uuid references public.orders(id),
 add column staff_response text check(length(staff_response)<=1200),
 add column proof_hidden boolean not null default true, add column archived_at timestamptz;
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
revoke all on function public.kez_reviews() from public,anon,authenticated;
grant execute on function public.kez_reviews() to anon,authenticated;
notify pgrst,'reload schema';
commit;
