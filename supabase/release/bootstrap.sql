-- Run inside the migration transaction. Never dispatch mail here.
do $ready$
begin
 if current_setting('kez.local_rehearsal',true)='on'
 or not exists(select from pg_available_extensions where name='pg_cron')
 or (to_regnamespace('cron') is not null and not exists(select from pg_extension where extname='pg_cron'))
 then raise exception 'unavailable or conflicting cron installation'; end if;
end $ready$;
create extension if not exists pg_cron;
do $cron$
begin
 if current_setting('cron.database_name',true) is distinct from current_database()
 or current_setting('cron.launch_active_jobs',true) is distinct from 'on'
 or to_regclass('cron.job') is null
 or not coalesce(has_function_privilege(current_user,to_regprocedure('cron.schedule(text,text,text)'),'execute'),false)
 or not coalesce(has_function_privilege(current_user,to_regprocedure('cron.alter_job(bigint,text,text,text,text,boolean)'),'execute'),false)
 then raise exception 'cron worker or API unavailable'; end if;
 if exists(select from cron.job where active or jobname in ('kez-mail','kez-stock-expiry','kez-support-expire'))
 then raise exception 'scheduler not drained'; end if;
end $cron$;
