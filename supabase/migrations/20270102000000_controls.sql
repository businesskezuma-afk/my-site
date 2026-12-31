begin;
set local lock_timeout='5s';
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
create function public.kez_save_controls(expected bigint,notice text,contact text,gcash boolean,bank boolean,warning integer,minutes integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_store_admin() then raise exception 'Staff required'; end if;
 lock table activity_private.controls in share row exclusive mode;
 if expected is distinct from (select max(revision) from activity_private.controls) then raise exception 'Reload settings';end if;
 insert into activity_private.controls(staff,notice,contact,gcash,bank,warning,minutes)
 values(auth.uid(),trim(notice),trim(contact),gcash,bank,warning,minutes);
 return public.kez_controls();
end $$;
revoke all on function public.kez_controls(),public.kez_save_controls(bigint,text,text,boolean,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.kez_controls() to anon,authenticated;
grant execute on function public.kez_save_controls(bigint,text,text,boolean,boolean,integer,integer) to authenticated;

-- Preserve retry results even if the staff disabled that method after checkout.
alter function public.support_action(text,text,jsonb) rename to kez_before_controls;
revoke all on function public.kez_before_controls(text,text,jsonb) from public,anon,authenticated,service_role;
create function public.support_action(op text,principal text,arg jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg activity_private.controls;
begin
 if op='checkout' then
  perform pg_advisory_xact_lock(hashtextextended(principal,0));
  if not exists(select from stock_private.attempts t where t.owner_key=principal and t.request_id=(arg->>'request')::uuid)
   and not exists(select from support_private.requests r where r.principal=$2 and r.request_id=(arg->>'request')::uuid) then
   select * into strict cfg from activity_private.controls order by revision desc limit 1;
   if not coalesce((arg->>'payment'='GCash' and cfg.gcash) or (arg->>'payment'='MariBank' and cfg.bank),false) then
    return '{"error":"payment_disabled"}';
   end if;
  end if;
 end if;
 return public.kez_before_controls(op,principal,arg);
end $$;
revoke all on function public.support_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.support_action(text,text,jsonb) to service_role;

create table activity_private.payment_checks(
 order_pk uuid primary key references public.orders(id),staff uuid not null,checked_at timestamptz not null default clock_timestamp(),
 method text,amount text);
alter table activity_private.payment_checks enable row level security;
-- Do not allow a staff user to verify their own purchase. Serialize against expiry/returns.
alter function public.kez_payment(text,text) rename to kez_before_controls_payment;
revoke all on function public.kez_before_controls_payment(text,text) from public,anon,authenticated,service_role;
create function public.kez_payment(code text,action text) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; payer mail_private.owners;
begin
 if auth.uid() is null or action is null or action not in ('verified','submitted') then raise exception 'Action unavailable';end if;
 select * into o from public.orders where order_id=code for update;
 if not found or o.status is distinct from 'Processing' or o.inventory_state in ('returned','expired','released') then raise exception 'Action unavailable';end if;
 select * into payer from mail_private.owners where order_pk=o.id;
 if action='verified' then
  if not public.is_store_admin() or payer.customer=auth.uid() then raise exception 'Action unavailable';end if;
  if payer.payment='verified' or o.inventory_state='sold' or exists(select from activity_private.payment_checks where order_pk=o.id) then return;end if;
  insert into activity_private.payment_checks(order_pk,staff,method,amount) values(o.id,auth.uid(),o.payment_method,o.price);
  if payer.order_pk is null and o.inventory_state is null then return;end if;
 elsif payer.customer is distinct from auth.uid() then raise exception 'Action unavailable';
 elsif payer.payment='submitted' and (o.inventory_state is null or o.reserved_until>clock_timestamp()) then return;
 end if;
 perform public.kez_before_controls_payment(code,action);
end $$;
revoke all on function public.kez_payment(text,text) from public,anon;
grant execute on function public.kez_payment(text,text) to authenticated;
create function stock_private.status_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare paid text;
begin
 if new.status is not distinct from old.status then return new;end if;
 if old.status is null or old.status not in ('Pending','Processing') or new.status is null or new.status not in ('Completed','Cancelled','Processing') then raise exception 'Invalid order transition'; end if;
 select payment into paid from mail_private.owners where order_pk=old.id;
 if exists(select from activity_private.payment_checks where order_pk=old.id) then paid:='verified';end if;
 if (new.status='Cancelled' and paid='verified' and old.inventory_state is distinct from 'returned')
 or (new.status='Completed' and paid is distinct from 'verified' and old.inventory_state is distinct from 'sold') then raise exception 'Reconcile payment first';end if;
 return new;
end $$;
create trigger check_order_transition before update of status on public.orders for each row execute function stock_private.status_guard();

-- Payment reports are not confirmations. Keep late submissions visible to staff.
create function public.kez_payment_states(codes text[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_store_admin() or cardinality(codes)>1000 then raise exception 'Staff required';end if;
 return (select coalesce(jsonb_object_agg(o.order_id,case
   when o.inventory_state='returned' then 'returned'
   when o.inventory_state='sold' or m.payment='verified' or exists(select from activity_private.payment_checks where order_pk=o.id) then 'verified'
   when m.payment='submitted' and (o.status='Cancelled' or o.reserved_until<=now()) then 'reconcile'
   when m.payment='submitted' then 'submitted'
   when m.customer is null then 'guest'
   else 'awaiting' end),'{}'::jsonb)
 from public.orders o left join mail_private.owners m on m.order_pk=o.id where o.order_id=any(codes));
end $$;
revoke all on function public.kez_payment_states(text[]) from public,anon;
grant execute on function public.kez_payment_states(text[]) to authenticated;
create function stock_private.guard_return() returns trigger language plpgsql set search_path='' as $$
begin
 if new.inventory_state='returned' and old.status is distinct from 'Completed' then raise exception 'Complete sale before return';end if;
 return new;
end $$;
create trigger return_complete_only before update of inventory_state on public.orders for each row execute function stock_private.guard_return();

-- Dedicated public product assets only. Legacy objects remain accessible but immutable to browser clients.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('kez-products','kez-products',true,5242880,array['image/webp']);
create policy product_insert on storage.objects for insert to authenticated
 with check(bucket_id='kez-products' and (select public.is_store_admin()));
create policy product_guard on storage.objects as restrictive for insert to authenticated
 with check(bucket_id not in ('images','kez-products') or
 (bucket_id='kez-products' and (select public.is_store_admin()) and name ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$'));
create policy product_guest on storage.objects as restrictive for insert to anon with check(bucket_id<>'kez-products');
create policy product_no_update on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id not in ('images','kez-products')) with check(bucket_id not in ('images','kez-products'));
create policy product_no_delete on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id not in ('images','kez-products'));
create policy product_no_listing on storage.objects as restrictive for select to anon,authenticated
 using(bucket_id<>'kez-products');
commit;
