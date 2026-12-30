begin;
set local lock_timeout='3s';
-- Install inside a reviewed transaction after order_recovery. Historical, manually verified cases only.
create table mail_private.uuid_transfers(
 case_id uuid primary key, order_pk uuid not null references public.orders,
 previous_id uuid not null, replacement_id uuid not null, reviewer uuid not null,
 reference text not null unique, transferred_at timestamptz not null default clock_timestamp());
alter table mail_private.uuid_transfers enable row level security;
revoke all on mail_private.uuid_transfers from public,anon,authenticated,service_role;
create function public.kez_transfer_history(ticket uuid, record_id uuid, prior uuid, replacement uuid, evidence text, verified boolean)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); code text; last_owner uuid;
begin
 if public.is_store_admin() is not true or actor is null or verified is not true
 or ticket is null or prior is null or replacement is null or prior=replacement or actor in (prior,replacement)
 or evidence is null or evidence !~ '^[A-Z0-9-]{8,64}$' then raise exception 'Verification required';end if;
 select o.order_id into strict code from public.orders o join mail_private.recovery r on r.linked=o.id
 where o.id=record_id and r.state='Approved' and o.status='Completed' and o.user_id is null for update of o;
 if exists(select from mail_private.uuid_transfers t where t.case_id=ticket and t.order_pk=record_id
 and t.previous_id=prior and t.replacement_id=replacement and t.reference=evidence and t.reviewer=actor)
 then return 'Already processed';end if;
 perform 1 from auth.users where id=replacement and email_confirmed_at is not null and deleted_at is null
 and (banned_until is null or banned_until<=now()) and coalesce(raw_app_meta_data->>'store_admin','false')='false'
 and coalesce(raw_app_meta_data->>'support_admin','false')='false' for share;
 if not found then raise exception 'Customer unavailable';end if;
 if exists(select from mail_private.outbox where customer=prior and summary->>'order'=code
 and state in ('queued','sending','review','failed')) then raise exception 'Reconcile pending mail';end if;
 select customer into last_owner from mail_private.owners where order_pk=record_id for update;
 if last_owner is distinct from prior then raise exception 'Owner mismatch or missing payment record';end if;
 update support_private.receipts set owner_hash='customer:'||replacement
 where order_pk=record_id and owner_hash='customer:'||prior and expires>now();
 if not found then raise exception 'Receipt mismatch';end if;
 update mail_private.owners set customer=replacement where order_pk=record_id and customer=prior;
 update activity_private.events set owner_id=replacement where owner_id=prior and not staff and reference=code
 and (event_key='order:'||record_id or starts_with(event_key,'status:'||record_id||':') or starts_with(event_key,'payment:'||record_id||':'));
 insert into mail_private.uuid_transfers(case_id,order_pk,previous_id,replacement_id,reviewer,reference)
 values(ticket,record_id,prior,replacement,actor,evidence);
 return 'Transferred';
end$$;
revoke all on function public.kez_transfer_history(uuid,uuid,uuid,uuid,text,boolean) from public,anon,service_role;
grant execute on function public.kez_transfer_history(uuid,uuid,uuid,uuid,text,boolean) to authenticated;

-- The caller supplies a server-validated user ID. Never expose object paths to clients.
create table mail_private.recovery_files(
 id uuid primary key default gen_random_uuid(),order_pk uuid not null references public.orders,
 object_id uuid not null unique default gen_random_uuid(),revoked_at timestamptz);
alter table mail_private.recovery_files enable row level security;
revoke all on mail_private.recovery_files from public,anon,authenticated,service_role;
create function public.kez_file_access(file_id uuid, subject uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select f.object_id from mail_private.recovery_files f
 join mail_private.owners m on m.order_pk=f.order_pk
 join support_private.receipts r on r.order_pk=m.order_pk
 join auth.users u on u.id=m.customer
 where f.id=file_id and f.revoked_at is null and m.customer=subject and r.owner_hash='customer:'||subject
 and r.expires>now() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
$$;
revoke all on function public.kez_file_access(uuid,uuid) from public,anon,authenticated;
grant execute on function public.kez_file_access(uuid,uuid) to service_role;
create function public.kez_my_files() returns table(file_id uuid, order_code text)
language sql stable security definer set search_path='' as $$
 select f.id,o.order_id::text from mail_private.recovery_files f
 join public.orders o on o.id=f.order_pk
 join mail_private.owners m on m.order_pk=f.order_pk
 where m.customer=auth.uid() and public.kez_file_access(f.id,auth.uid()) is not null
 order by o.order_id, f.id
$$;
revoke all on function public.kez_my_files() from public,anon,service_role;
grant execute on function public.kez_my_files() to authenticated;
-- Service uploads only. Restrictive policies also cover future permissive policies.
create policy recovery_private_only on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id <> 'kez-recovery') with check(bucket_id <> 'kez-recovery');
insert into storage.buckets(id,name,public,file_size_limit)
 values('kez-recovery','kez-recovery',false,3145728);
notify pgrst,'reload schema';
commit;
