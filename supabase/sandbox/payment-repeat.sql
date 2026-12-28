-- Inventory lab only. Preserve the deployed function's locks, grants and MFA checks.
do $migration$
declare
  definition text := pg_get_functiondef('public.kez_lab_catalog(text,uuid,text,uuid,integer,integer)'::regprocedure);
  original text := $old$if action='verify' and h.verified_at is not null then return '"verified"';end if;$old$;
  updated text := replace(original, '"verified"', '"already_verified"');
begin
  if strpos(definition, updated)>0 then return; end if;
  if strpos(definition, original)=0 or strpos(definition,'inventory_lab.reservations')=0 then
    raise exception 'Unexpected inventory lab function version';
  end if;
  execute replace(definition, original, updated);
end $migration$;
