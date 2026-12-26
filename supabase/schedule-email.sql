-- Optional deployment step after testing /api/email-dispatch.
-- Enable pg_cron, pg_net and Vault first. Do not put secret values in SQL history.
-- Vault keys kez_dispatch_secret, kez_dispatch_origin, optional kez_preview_bypass.
-- URL is constrained so the token cannot be sent to arbitrary hosts.
begin;
create function mail_private.dispatch() returns void language plpgsql security definer set search_path='' as $$
declare site text; secret text; bypass text; headers jsonb;
begin
  select decrypted_secret into strict site from vault.decrypted_secrets where name='kez_dispatch_origin';
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='kez_dispatch_secret';
  if site is null or site not in ('https://kezrblx.xyz','https://kezrblx.vercel.app',
    'https://kezrblx-git-feature-resend-email-auth-businesskezuma-2312.vercel.app')
    or secret is null or length(secret)<32 then raise exception 'Invalid dispatch configuration'; end if;
  if not exists(select from mail_private.outbox where state in ('queued','sending') and next_at<=now()) then return; end if;
  headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json');
  if site like '%-businesskezuma-2312.vercel.app' then
    select decrypted_secret into strict bypass from vault.decrypted_secrets where name='kez_preview_bypass';
    headers:=headers||jsonb_build_object('x-vercel-protection-bypass',bypass);
  end if;
  perform net.http_post(url:=site||'/api/email-dispatch',headers:=headers,body:='{}'::jsonb,timeout_milliseconds:=55000);
end $$;
revoke all on function mail_private.dispatch() from public,anon,authenticated,service_role;
select cron.schedule('kez-mail','* * * * *','select mail_private.dispatch()');
commit;
