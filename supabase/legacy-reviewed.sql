-- Optional, operator-only AFTER secure backups and review. Never run automatically.
-- One reviewed identity at a time. No links are created by registration alone.
begin;
create function mail_private.adopt_legacy(legacy bigint, identity_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare addr text; linked integer;
begin
  select lower(trim(email)) into strict addr from public.users where id=legacy for update;
  if addr is null or addr='' or (select count(*) from public.users where lower(trim(email))=addr)<>1 then
    raise exception 'Ambiguous legacy identity';
  end if;
  perform 1 from auth.users where id=identity_id and lower(trim(email))=addr and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until<=now())
    and (raw_app_meta_data->>'store_admin') is distinct from 'true'
    and (raw_app_meta_data->>'support_admin') is distinct from 'true' for update;
  if not found then raise exception 'Verified customer required'; end if;
  insert into mail_private.legacy(legacy_id,customer) values(legacy,identity_id);
  insert into mail_private.owners(order_pk,customer)
    select id,identity_id from public.orders where user_id::text=legacy::text;
  get diagnostics linked=row_count;
  insert into support_private.receipts(order_pk,owner_hash,expires)
    select id,'customer:'||identity_id,'infinity' from public.orders where user_id::text=legacy::text;
  return linked;
end $$;
revoke all on function mail_private.adopt_legacy(bigint,uuid) from public,anon,authenticated,service_role;
commit;
