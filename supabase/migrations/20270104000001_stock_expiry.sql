-- Require a working scheduler at installation. Only a loopback rehearsal may opt out.
begin;
do $schedule$
declare
  scheduled_job_id bigint;
  task constant text := 'select public.kez_stock_expire()';
begin
  if current_setting('kez.local_rehearsal', true) = 'on'
     and inet_server_addr() in ('127.0.0.1'::inet, '::1'::inet)
     and not exists (select from pg_available_extensions where name='pg_cron') then
    raise warning 'Local rehearsal only: use the psql timer test. No persistent worker installed.';
    return;
  end if;

  create extension if not exists pg_cron;
  if current_setting('cron.launch_active_jobs',true)='off' then
    raise exception 'pg_cron is disabled';
  end if;
  if exists(select from cron.job where jobname='kez-stock-expiry'
            and (username<>current_user or database<>current_database())) then
    raise exception 'Check the existing stock expiry job owner and database';
  end if;
  -- Reuse the name registered by the earlier stock migration.
  scheduled_job_id:=cron.schedule('kez-stock-expiry','* * * * *',task);
  if (select count(*) from cron.job where jobname='kez-stock-expiry')<>1
     or not exists(select from cron.job where jobid=scheduled_job_id and active
        and schedule='* * * * *' and command=task
        and username=current_user and database=current_database()) then
    raise exception 'Expected one active stock expiry job in this database';
  end if;
end $schedule$;
commit;
