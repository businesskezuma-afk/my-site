-- Apply after the support migration, in an isolated project first.
begin;
do $$
declare t text; cols text; p record;
begin
  foreach t in array array['users','orders','messages','conversations','accounts','settings','vouches'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('alter table public.%I force row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    select string_agg(quote_ident(column_name),',') into cols
      from information_schema.columns where table_schema='public' and table_name=t;
    execute format('revoke all (%s) on public.%I from public,anon,authenticated',cols,t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
  end loop;
end $$;

-- No browser grants on legacy identities or legacy chat. Check live staff
-- membership, including revocations, independently of cached JWT metadata.
create function public.is_store_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users
    where id=auth.uid() and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until<=now())
      and raw_app_meta_data->'store_admin'='true'::jsonb)
$$;
revoke all on function public.is_store_admin() from public,anon;
grant execute on function public.is_store_admin() to authenticated;

grant select,update(status) on public.orders to authenticated;
create policy staff_orders on public.orders for all to authenticated
  using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

grant select,insert,update,delete on public.accounts,public.settings to authenticated;
grant select on public.accounts to anon;
grant select(key,value) on public.settings to anon;
create policy catalog on public.accounts for select to anon,authenticated using (status='Available');
create policy storefront on public.settings for select to anon,authenticated
  using (key in ('site_announcement','shop_status'));
create policy inventory_staff on public.accounts for all to authenticated
  using ((select public.is_store_admin())) with check ((select public.is_store_admin()));
create policy settings_staff on public.settings for all to authenticated
  using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

-- No SELECT on order_code. Limit public columns even after schema additions.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name),',') into cols from information_schema.columns
  where table_schema='public' and table_name='vouches' and column_name=any(
    string_to_array('customer_name,game,item_id,rating,feedback,image_url,price,money,money_per_second,speed,steals,rebirth,admin_panel,level,bounty,fruit,fighting_style,race,mc_access,mc_platform,mc_rank,mc_capes,status,date_added',','));
  execute format('grant select(id,%s),insert(order_code,%s) on public.vouches to anon,authenticated',cols,cols);
  if pg_get_serial_sequence('public.vouches','id') is not null then
    execute format('grant usage on sequence %s to anon,authenticated',pg_get_serial_sequence('public.vouches','id'));
  end if;
end $$;
grant update(status),delete on public.vouches to authenticated;
create policy approved on public.vouches for select to anon,authenticated using (status='Approved');
create policy pending on public.vouches for insert to anon,authenticated
  with check (status='Pending' and rating between 1 and 5
    and length(btrim(customer_name)) between 1 and 100 and length(feedback) between 1 and 4000);
create policy review_staff on public.vouches for all to authenticated
  using ((select public.is_store_admin())) with check ((select public.is_store_admin()));

-- Existing permissive policies must not authorize writes to storefront images.
do $$
declare op text;
begin
  if to_regclass('storage.objects') is not null then
    foreach op in array array['insert','update','delete'] loop
      execute format('create policy %I on storage.objects as restrictive for %s to anon %s',
        'images_guest_'||op,op,case when op='insert' then 'with check' else 'using' end||' (bucket_id <> ''images'')'
        ||case when op='update' then ' with check (bucket_id <> ''images'')' else '' end);
      execute format('create policy %I on storage.objects as restrictive for %s to authenticated %s (bucket_id <> ''images'' or (select public.is_store_admin()))',
        'images_guard_'||op,op,case when op='insert' then 'with check' else 'using' end);
    end loop;
    execute 'create policy images_staff on storage.objects for all to authenticated using (bucket_id=''images'' and (select public.is_store_admin()))';
  end if;
end $$;
commit;
