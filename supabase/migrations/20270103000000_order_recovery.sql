-- After support, Auth, email and staff MFA. No automatic enrollment.
begin;
create table mail_private.recoverable (
  order_pk uuid primary key references public.orders(id),
  code text not null unique
);
create table mail_private.recovery (
  id uuid primary key default gen_random_uuid(),
  customer uuid not null,
  code text not null,
  submitted timestamptz not null default now(),
  state text not null default 'Pending' check(state in ('Pending','Approved','Declined')),
  reviewer uuid, decided timestamptz, case_ref text,
  linked uuid unique references mail_private.recoverable(order_pk)
);
create unique index recovery_pending on mail_private.recovery(customer,code) where state='Pending';
alter table mail_private.recoverable enable row level security;
alter table mail_private.recovery enable row level security;
revoke all on mail_private.recoverable,mail_private.recovery from public,anon,authenticated,service_role;

create function public.kez_recovery(op text, input jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); target uuid; r mail_private.recovery; entry uuid;
  code_in text:=trim(input->>'code'); ref text:=trim(input->>'reference');
  staff boolean:=op in ('queue','approve','decline');
begin
  if actor is null or op is null or op not in ('request','mine','queue','approve','decline')
    or (staff and not public.is_store_admin()) then raise exception 'Access denied'; end if;
  if not staff then
    if not exists(select from auth.users where id=actor and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until<=now())
      and raw_app_meta_data->>'store_admin' is distinct from 'true'
      and raw_app_meta_data->>'support_admin' is distinct from 'true') then raise exception 'Access denied'; end if;
  end if;
  if op='request' then
    if code_in is null or code_in !~ '^[a-zA-Z0-9_-]{3,80}$' then raise exception 'Invalid code'; end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,101));
    if exists(select from mail_private.recovery where customer=actor and code=code_in and state='Pending') then return 'true'; end if;
    if (select count(*) from mail_private.recovery where customer=actor and submitted>now()-interval '1 day')>=5
      or (select count(*) from mail_private.recovery where customer=actor and state='Pending')>=5 then raise exception 'Request limit'; end if;
    insert into mail_private.recovery(customer,code) values(actor,code_in);
    return 'true';
  elsif op='mine' then
    return coalesce((select jsonb_agg(t) from (select id,code,state,submitted from mail_private.recovery
      where customer=actor order by submitted desc limit 25)t),'[]');
  elsif op='queue' then
    return coalesce((select jsonb_agg(t) from (select q.id,q.code,q.submitted,q.customer from mail_private.recovery q
      where q.state='Pending' order by q.submitted,q.id limit 50)t),'[]');
  end if;
  if ref is null or ref !~ '^CASE-[A-Z0-9-]{6,40}$' then raise exception 'Case reference required'; end if;
  select * into strict r from mail_private.recovery where id=(input->>'id')::uuid for update;
  if r.state<>'Pending' or r.customer=actor then raise exception 'Review unavailable'; end if;
  if op='approve' then
    if input->'verified' is distinct from 'true'::jsonb then raise exception 'Verification required'; end if;
    select id into target from auth.users where id=r.customer and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until<=now())
      and raw_app_meta_data->>'store_admin' is distinct from 'true'
      and raw_app_meta_data->>'support_admin' is distinct from 'true' for update;
    if target is null then raise exception 'Customer unavailable'; end if;
    select o.id into strict entry from public.orders o join mail_private.recoverable k on k.order_pk=o.id
      where k.code=r.code and o.order_id=k.code and o.user_id is null and o.status='Completed'
      and not exists(select from support_private.receipts where order_pk=o.id)
      and not exists(select from mail_private.owners where order_pk=o.id) for update of o;
    insert into mail_private.owners(order_pk,customer) values(entry,target);
    insert into support_private.receipts(order_pk,owner_hash,expires) values(entry,'customer:'||target,'infinity');
  end if;
  update mail_private.recovery set state=case when op='approve' then 'Approved' else 'Declined' end,
    reviewer=actor,decided=clock_timestamp(),case_ref=ref,linked=entry where id=r.id;
  return 'true';
end $$;
revoke all on function public.kez_recovery(text,jsonb) from public,anon,service_role;
grant execute on function public.kez_recovery(text,jsonb) to authenticated;
commit;
