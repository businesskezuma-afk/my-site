\ir email-db.sql
alter table public.accounts add column listing_type text,add column account text;
\ir ../supabase/migrations/20261230000000_stock.sql
insert into public.accounts(id,price,game,status,listing_type) values('stock-test',30,'Game','Available','Item'),('one',1,'Game','Available','Item');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
('00000000-0000-0000-0000-000000000009','staff@example.invalid',now(),'{"store_admin":true}'),
('00000000-0000-0000-0000-000000000008','user@example.invalid',now(),'{}');
select set_config('test.uid','00000000-0000-0000-0000-000000000009',false);
do $$
declare u text:='customer:00000000-0000-0000-0000-000000000008';staff text:=auth.uid()::text;
p jsonb:=jsonb_build_object('item','stock-test','quantity',2,'unitPrice',30,'payment','GCash','request',gen_random_uuid());
c text;
begin
 assert public.is_store_admin();
 perform public.kez_save_item('{"id":"widget","account":"Widget","listing_type":"Item","price":5,"status":"Available"}',false,25,3,15,null,'initial');
 perform public.kez_save_item('{"id":"widget","account":"Widget","listing_type":"Item","price":6,"status":"Available"}',true,10,3,15,25,'count');
 assert (select available=10 from public.kez_stock() where product='widget');
 assert not has_function_privilege('authenticated','public.kez_original_action(text,text,jsonb)','execute');
 assert public.support_action('checkout',u,p)?'error';
 perform public.kez_stock_edit('one',1,1,10,null);
 perform public.kez_stock_edit('stock-test',25,3,10,null);
 assert (select available=25 from public.kez_stock() where product='stock-test');
 perform public.kez_stock_edit('stock-test',10,3,10,25);
 assert (select available=10 from public.kez_stock() where product='stock-test');
 assert public.support_action('checkout',u,p||'{"quantity":0}')?'error';
 assert public.support_action('checkout',u,p||'{"unitPrice":1}')?'error';
 assert public.support_action('checkout',u,p||'{"quantity":11}')?'error';
 c:=public.support_action('checkout',u,p)->>'code';
 assert c=public.support_action('checkout',u,p)->>'code';
 assert (select available=8 from public.kez_stock() where product='stock-test');
 assert (select quantity=2 and unit_price=30 and price='₱60' from public.orders where order_id=c);
 assert public.support_action('history','other','{}')='[]';
 perform set_config('test.uid',split_part(u,':',2),true);
 begin perform public.kez_stock_edit('stock-test',20,0,10,10);raise exception 'unexpected';exception when others then assert sqlerrm='Staff required';end;
 perform public.kez_payment(c,'submitted');
 perform set_config('test.uid',staff,true);
 perform public.kez_payment(c,'verified');
 perform public.kez_payment(c,'verified');
 update public.orders set status='Completed' where order_id=c;
 assert (select total=8 and held=0 from stock_private.balance where product='stock-test');
 perform public.kez_stock_return(c,'authorized');
 perform public.kez_stock_return(c,'repeat');
 assert (select total=10 from stock_private.balance where product='stock-test');
 p:=p||jsonb_build_object('request',gen_random_uuid());
 c:=public.support_action('checkout',u,p)->>'code';
 update public.orders set status='Cancelled' where order_id=c;
 assert (select available=10 from public.kez_stock() where product='stock-test');
 c:=public.support_action('checkout',u,p||jsonb_build_object('request',gen_random_uuid()))->>'code';
 update public.orders set reserved_until=now()-interval '1 second' where order_id=c;
 assert public.kez_stock_expire()=1;
 assert public.kez_stock_expire()=0;
 assert (select available=10 from public.kez_stock() where product='stock-test');
 update public.accounts set status='Hidden' where id='stock-test';
 perform public.kez_stock_edit('stock-test',30,3,10,10);
 assert not exists(select from public.kez_stock() where product='stock-test');
 begin perform public.kez_stock_edit('stock-test',-1,3,10,30);raise exception 'negative'; exception when check_violation then null;end;
 assert public.support_action('checkout',u,jsonb_build_object('item','DG-test','payment','GCash','request',gen_random_uuid()))?'code';
end $$;
create function public.race() returns text language sql as $$
 select public.support_action('checkout',gen_random_uuid()::text,jsonb_build_object('item','one','quantity',1,'unitPrice',1,'payment','GCash','request',gen_random_uuid()))->>'code'
$$;
