-- Run as part of a sandbox recovery transaction before enabling checkout.
-- Only fill an empty controls table. Preserve existing staff revisions.
do $restore$
begin
  if current_setting('kez.sandbox_restore',true) is distinct from 'on' then
    raise exception 'Sandbox restore context required';
  end if;
  lock table activity_private.controls in share row exclusive mode;
  if not exists (select from activity_private.controls) then
    insert into activity_private.controls(notice,contact,gcash,bank,warning,minutes)
    values ('Sandbox test only. Do not pay.','sandbox.test',true,true,3,15);
  end if;
  if jsonb_typeof(public.kez_controls()->'revision') is distinct from 'number' then
    raise exception 'Store revision unavailable after restore';
  end if;
end $restore$;
