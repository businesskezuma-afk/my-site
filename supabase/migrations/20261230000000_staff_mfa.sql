begin;
create or replace function public.staff_mfa_ok(role_name text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.users u
    join auth.sessions s on s.user_id=u.id
    join auth.mfa_factors f on f.user_id=u.id and f.id=s.factor_id
    where role_name in ('store_admin','support_admin')
      and u.id=auth.uid() and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and u.raw_app_meta_data->role_name='true'::jsonb
      and auth.jwt()->>'aal'='aal2'
      and s.id::text=auth.jwt()->>'session_id' and s.aal='aal2'
      and (s.not_after is null or s.not_after>now())
      and f.status='verified' and f.factor_type='totp'
  )
$$;
revoke all on function public.staff_mfa_ok(text) from public,anon;
grant execute on function public.staff_mfa_ok(text) to authenticated;

create or replace function public.is_store_admin()
returns boolean language sql stable security definer set search_path='' as $$
  select public.staff_mfa_ok('store_admin')
$$;
revoke all on function public.is_store_admin() from public,anon;
grant execute on function public.is_store_admin() to authenticated;
commit;
