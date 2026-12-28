-- Sandbox only. No secret literals in SQL history.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin
 if not exists(select from vault.secrets where name='kez_sandbox_timer') then
   perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'kez_sandbox_timer');
 end if;
end $$;
create or replace function public.kez_timer_valid(candidate text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from vault.decrypted_secrets where name='kez_sandbox_timer'
   and sha256(convert_to(candidate,'UTF8'))=sha256(convert_to(decrypted_secret,'UTF8')));
$$;
revoke all on function public.kez_timer_valid(text) from public,anon,authenticated;
grant execute on function public.kez_timer_valid(text) to service_role;
create or replace function mail_private.sandbox_tick() returns void
language plpgsql security definer set search_path='' as $$
declare token text;
begin
 if not exists(select from mail_private.outbox where state in ('queued','sending') and next_at<=now()) then return; end if;
 select decrypted_secret into strict token from vault.decrypted_secrets where name='kez_sandbox_timer';
 perform net.http_post(url:='https://hbldnqkdsigpidachkps.supabase.co/functions/v1/kez-sandbox-mail/tick',
 headers:=jsonb_build_object('Authorization','Bearer '||token,'Content-Type','application/json'),
 body:='{}'::jsonb,timeout_milliseconds:=55000);
end $$;
revoke all on function mail_private.sandbox_tick() from public,anon,authenticated,service_role;
select cron.schedule('kez-sandbox-mail','* * * * *','select mail_private.sandbox_tick()');
commit;
