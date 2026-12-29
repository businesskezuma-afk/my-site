-- Use psql 16+ on a disposable local database with all application migrations.
-- Caller starts a transaction and supplies an authenticated staff fixture.
-- The stock and clock changes below are always rolled back.
\set ON_ERROR_STOP on
set local plpgsql.check_asserts=on;
savepoint before_price_test;
do $$
declare
  owner_key text := 'customer:00000000-0000-0000-0000-000000000008';
  payload jsonb := jsonb_build_object('item','qa-price-expiry','quantity',7,'unitPrice',12.50,
    'name','QA','contact','local@example.invalid','request',gen_random_uuid(),
    'payment',case when (public.kez_controls()->>'gcash')::boolean then 'GCash' else 'MariBank' end);
  code text;
  bad text;
begin
  assert public.is_store_admin();
  assert not has_function_privilege('authenticated','public.kez_before_reviews(text,text,jsonb)','execute');
  assert not has_function_privilege('anon','public.kez_stock_expire()','execute');
  assert not has_function_privilege('authenticated','public.kez_stock_expire()','execute');
  assert stock_private.item_amount(' 0.00 ')=0;
  assert stock_private.item_amount(null) is null;
  foreach bad in array array['','not-number','NaN','Infinity','-1','1.2.3','12,50','₱12.50','1e3'] loop
    assert stock_private.item_amount(bad) is null;
  end loop;
  perform public.kez_save_item('{"id":"qa-price-expiry","account":"QA","game":"Sandbox","listing_type":"Item","price":12.50,"status":"Available"}',
    false,10,2,10,null,'local fixture');
  if (select pg_typeof(price)='text'::regtype from public.accounts where id='qa-price-expiry') then
    update public.accounts set price='bad' where id='qa-price-expiry';
    assert public.support_action('checkout',owner_key,payload)->>'error'='invalid';
    update public.accounts set price=' 12.50 ' where id='qa-price-expiry';
  end if;
  assert public.support_action('checkout',owner_key,payload||'{"unitPrice":"NaN"}')->>'error'='invalid';
  assert public.support_action('checkout',owner_key,payload||'{"unitPrice":12.49}')->>'error'='invalid';
  code:=public.support_action('checkout',owner_key,payload)->>'code';
  assert code is not null;
  assert public.support_action('checkout',owner_key,payload)->>'code'=code;
  assert (select quantity=7 and unit_price=12.5 and replace(price,'₱','')::numeric=87.5
    from public.orders where order_id=code);
  update public.orders set reserved_until=clock_timestamp()+interval '1 second' where order_id=code;
  assert public.support_action('checkout',owner_key,payload||jsonb_build_object('quantity',1,'request',gen_random_uuid()))?'code';
  assert (select available=2 from public.kez_stock() where product='qa-price-expiry');
end $$;
-- Run immediately, after the first deadline, and again to detect duplicate release.
select public.kez_stock_expire() as expired
\watch interval=2 count=3
do $$begin
  assert (select count(*)=1 from public.orders where item_id='qa-price-expiry' and inventory_state='expired' and status='Cancelled');
  assert (select count(*)=1 from public.orders where item_id='qa-price-expiry' and inventory_state='held' and quantity=1);
  assert (select total=10 and held=1 from stock_private.balance where product='qa-price-expiry');
end $$;
rollback to before_price_test;
release savepoint before_price_test;
