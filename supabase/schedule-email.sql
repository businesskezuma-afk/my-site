-- Optional deployment step after testing /api/email-dispatch.
-- Enable pg_cron, pg_net and Vault first. Do not put secret values in SQL history.
-- Vault keys kez_dispatch_secret, kez_dispatch_origin, optional kez_preview_bypass.
-- URL is constrained so the token cannot be sent to arbitrary hosts.
begin;
do $$begin
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null
     or current_setting('cron.launch_active_jobs',true)='off'
     or exists(select from cron.job where jobname='kez-mail' and
       (username<>current_user or database<>current_database())) then
    raise exception 'Check pg_net, cron and mail job ownership';
  end if;
end $$;
create or replace function mail_private.dispatch(check_only boolean) returns void language plpgsql security definer set search_path='' as $$
declare site text; secret text; bypass text; headers jsonb;
begin
  select decrypted_secret into strict site from vault.decrypted_secrets where name='kez_dispatch_origin';
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='kez_dispatch_secret';
  if site is null or site not in ('https://kezrblx.xyz','https://kezrblx.vercel.app',
    'https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app')
    or secret is null or length(secret)<32 then raise exception 'Invalid dispatch configuration'; end if;
  if check_only is false and not exists(select from mail_private.outbox where state in ('queued','sending') and next_at<=now()) then return; end if;
  headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json');
  if site like '%-businesskezuma-2312.vercel.app' then
    select decrypted_secret into strict bypass from vault.decrypted_secrets where name='kez_preview_bypass';
    if nullif(trim(bypass),'') is null then raise exception 'Missing bypass'; end if;
    headers:=headers||jsonb_build_object('x-vercel-protection-bypass',bypass);
  end if;
  if check_only is false then
    perform net.http_post(url:=site||'/api/email-dispatch',headers:=headers,body:='{}'::jsonb,timeout_milliseconds:=55000);
  end if;
end $$;
revoke all on function mail_private.dispatch(boolean) from public,anon,authenticated,service_role;
select mail_private.dispatch(true);
create or replace function mail_private.dispatch() returns void language sql security definer set search_path='' as $$
  select mail_private.dispatch(false)
$$;
revoke all on function mail_private.dispatch() from public,anon,authenticated,service_role;
select cron.schedule('kez-mail','* * * * *','select mail_private.dispatch()');
do $$begin
  if (select count(*) from cron.job where jobname='kez-mail')<>1 or not exists(
    select from cron.job where jobname='kez-mail' and active and schedule='* * * * *'
    and command='select mail_private.dispatch()' and username=current_user and database=current_database()
  ) then raise exception 'Mail scheduler verification failed'; end if;
end $$;
commit;
