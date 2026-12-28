begin;
create function public.kez_lab_member() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from inventory_lab.staff l join auth.users u on u.id=l.uid
 where l.uid=auth.uid() and l.until_at>now() and u.email_confirmed_at is not null
 and u.deleted_at is null and coalesce(u.banned_until,now())<=now())
$$;
revoke all on function public.kez_lab_member() from public,anon;
grant execute on function public.kez_lab_member() to authenticated;
alter function public.kez_lab_staff(text,jsonb,text) set schema inventory_lab;
revoke all on function inventory_lab.kez_lab_staff(text,jsonb,text) from public,anon,authenticated;
create function public.kez_lab_staff(op text, entry jsonb default '{}', original text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.kez_lab_member() or not exists(
  select from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
  where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
  and auth.jwt()->>'aal'='aal2' and s.aal='aal2'
  and (s.not_after is null or s.not_after>now()) and f.status='verified' and f.factor_type='totp'
 ) then raise exception 'Staff access denied'; end if;
 return inventory_lab.kez_lab_staff(op,entry,original);
end $$;
revoke all on function public.kez_lab_staff(text,jsonb,text) from public,anon;
grant execute on function public.kez_lab_staff(text,jsonb,text) to authenticated;
commit;
