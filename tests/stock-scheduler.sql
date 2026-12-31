-- Disposable fixture database only. This file creates test roles and objects.
\set ON_ERROR_STOP on
set plpgsql.check_asserts=on;
\if :{?with_cron}
  -- Exercise installation and repeatability without leaving a worker behind.
  begin;
  do $$begin assert to_regclass('cron.job') is null; end$$;
  \ir ../supabase/release/bootstrap.sql
  \ir ../supabase/release/bootstrap.sql
  do $$begin assert not exists(select from cron.job); end$$;
  rollback;
  do $$begin assert to_regclass('cron.job') is null; end$$;
\endif
\ir controls-db.sql
\ir ../supabase/migrations/20270104000000_item_price.sql
begin;
\ir item-price-expiry.sql
rollback;
-- Exercise the same handler with the older catalog type as well.
alter table public.accounts alter column price type text using price::text;
-- Drop cached PL/pgSQL expression plans belonging to the numeric schema.
\connect -reuse-previous=on -
set test.uid='00000000-0000-0000-0000-000000000009';
begin;
\ir item-price-expiry.sql
rollback;
\if :{?with_cron}
  \ir ../supabase/migrations/20270104000001_stock_expiry.sql
  \ir ../supabase/migrations/20270104000001_stock_expiry.sql
  \ir ../supabase/migrations/20270104000002_reconcile_jobs.sql
  \ir ../supabase/migrations/20270104000002_reconcile_jobs.sql
  insert into support_private.threads(owner_hash,updated_at) values ('cron-test',now()-interval '11 minutes');
  -- A background session has no user JWT.
  create or replace function auth.uid() returns uuid language sql as $$
    select nullif(current_setting('test.uid',true),'')::uuid
  $$;
  do $$begin
    perform public.kez_save_item('{"id":"cron-qa","account":"QA","game":"Test","listing_type":"Item","price":6,"status":"Available"}',false,10,2,10,null,'timer test');
    assert public.support_action('checkout','customer:00000000-0000-0000-0000-000000000008',
      jsonb_build_object('item','cron-qa','quantity',7,'unitPrice',6,'payment','GCash','request',gen_random_uuid()))?'code';
    update public.orders set reserved_until=clock_timestamp()+interval '1 second' where item_id='cron-qa';
    assert (select held=7 from stock_private.balance where product='cron-qa');
  end $$;
  -- Wait for a real cron tick with no direct call to the expiry function.
  do $$begin
    for i in 1..80 loop
      exit when exists(select from support_private.threads where owner_hash='cron-test' and mode='archived') and exists(select from public.orders where item_id='cron-qa' and inventory_state='expired');
      perform pg_sleep(1);
    end loop;
    assert (select mode='archived' from support_private.threads where owner_hash='cron-test');
    assert (select count(*)=1 from cron.job where jobname='kez-support-expire' and active);
    assert (select count(*)=1 from cron.job where jobname='kez-stock-expiry' and active);
    assert (select total=10 and held=0 from stock_private.balance where product='cron-qa');
    assert (select count(*)=1 from stock_private.moves where product='cron-qa' and kind='expire');
    assert (select status='Cancelled' and inventory_state='expired' from public.orders where item_id='cron-qa');
  end $$;
\endif
