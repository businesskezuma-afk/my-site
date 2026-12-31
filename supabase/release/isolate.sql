-- Require independent upstream isolation throughout the maintenance window.
do $isolate$
declare r record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('kez_maintenance',0))
 then raise exception 'cutover already in progress'; end if;
 if to_regclass('auth.users') is null or to_regclass('storage.objects') is null
 or to_regclass('storage.buckets') is null or to_regclass('public.orders') is null
 then raise exception 'unexpected isolation scope'; end if;
 if exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','auth','storage') and c.relkind in ('r','p')
   and not has_table_privilege(current_user,c.oid,'UPDATE,DELETE,TRUNCATE'))
 then raise exception 'incomplete table lock coverage'; end if;
 if to_regclass('cron.job') is not null then
   if exists(select from cron.job where active) or exists(
     select from cron.job_run_details where status in ('starting','running','connecting','sending'))
   then raise exception 'scheduler still active'; end if;
 end if;
 if to_regclass('net.http_request_queue') is not null then
   if exists(select from net.http_request_queue) then raise exception 'outbound HTTP pending'; end if;
 end if;
 for r in select format('%I.%I',n.nspname,c.relname) as rel
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','auth','storage') and c.relkind in ('r','p') order by 1
 loop
   execute format('lock table %s in share mode nowait',r.rel);
 end loop;
end $isolate$;
