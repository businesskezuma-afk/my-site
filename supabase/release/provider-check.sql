-- Read-only evidence for provider-owned metadata. This cannot replace a write freeze.
-- Execute in a fresh READ COMMITTED transaction and compare the returned digest
-- with an independently recorded baseline before and after the maintenance window.
do $monitor$
declare r record; n int:=0;
begin
 if current_setting('transaction_isolation') <> 'read committed' then
   raise exception 'fresh READ COMMITTED observations required';
 end if;
 for r in select c.oid,ns.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) owner
   from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
   where (ns.nspname='auth' and c.relname='schema_migrations')
      or (ns.nspname='storage' and c.relname in ('migrations','buckets_vectors','vector_indexes'))
   order by c.oid
 loop
   n:=n+1;
   if r.relkind<>'r' or r.owner<>(case when r.nspname='auth' then 'supabase_auth_admin' else 'supabase_storage_admin' end)
      or not has_table_privilege(current_user,r.oid,'SELECT')
      or row_security_active(r.oid)
      or exists(select from unnest(array['anon','authenticated','service_role','authenticator','postgres']) a(role_name)
         where has_table_privilege(role_name,r.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
            or has_any_column_privilege(role_name,r.oid,'INSERT,UPDATE'))
   then raise exception 'unexpected provider ownership, visibility or grants'; end if;
   execute format('lock table %I.%I in access share mode nowait',r.nspname,r.relname);
   if exists(select from pg_locks where database=(select oid from pg_database where datname=current_database())
      and relation=r.oid and mode not in ('AccessShareLock','RowShareLock') and pid is distinct from pg_backend_pid())
   then raise exception 'provider table busy'; end if;
 end loop;
 if n<>4 then raise exception 'provider scope changed'; end if;
 if exists(select from storage.buckets_vectors) or exists(select from storage.vector_indexes)
 then raise exception 'active vector data needs separate isolation'; end if;
end $monitor$;
with evidence as (
 select tableoid as rel,xmin::text as version,to_jsonb(t)::text as payload from auth.schema_migrations t
 union all select tableoid,xmin::text,to_jsonb(t)::text from storage.migrations t
 union all select tableoid,xmin::text,to_jsonb(t)::text from storage.buckets_vectors t
 union all select tableoid,xmin::text,to_jsonb(t)::text from storage.vector_indexes t
)
select set_config('kez.provider_digest',encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(rel,version,payload)
 order by rel,version,payload collate "C")::text,'[]'),'UTF8')),'hex'),true) as provider_digest from evidence;
