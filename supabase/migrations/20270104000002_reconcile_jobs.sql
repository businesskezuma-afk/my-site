-- Reconcile installations where support predates pg_cron. Stock migration installs it.
begin;
do $jobs$
declare j record; scheduled bigint;
begin
  if current_setting('kez.local_rehearsal',true)='on'
     and inet_server_addr() in ('127.0.0.1'::inet,'::1'::inet)
     and not exists(select from pg_available_extensions where name='pg_cron')
     and to_regclass('cron.job') is null then
    raise warning 'Local rehearsal without background workers';
    return;
  end if;
  if current_setting('cron.launch_active_jobs',true)='off' then
    raise exception 'pg_cron disabled';
  end if;
  for j in select * from (values
    ('kez-stock-expiry','public.kez_stock_expire()'),
    ('kez-support-expire','support_private.expire()')
  ) as tasks(label,fn) loop
    if to_regprocedure(j.fn) is null or exists(select from cron.job where jobname=j.label
      and (username<>current_user or database<>current_database())) then
      raise exception 'Check function and job ownership for %',j.label;
    end if;
    scheduled:=cron.schedule(j.label,'* * * * *','select '||j.fn);
    if (select count(*) from cron.job where jobname=j.label)<>1 or not exists(
      select from cron.job where jobid=scheduled and active and schedule='* * * * *'
      and command='select '||j.fn and username=current_user and database=current_database()
    ) then raise exception 'Scheduler verification failed for %',j.label; end if;
  end loop;
end $jobs$;
commit;
