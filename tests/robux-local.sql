-- Disposable local cluster only.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns text language sql as $$select 'fixture'::text$$;
create function public.staff_mfa_ok(text) returns boolean language sql as $$select current_setting('fixture.staff')='yes'$$;
create table public.accounts(id text primary key, game text, account text,listing_type text,status text,price numeric,product_description text);
create table public.orders(item_id text,game text,customer_name text);
\i stock-fixture.sql
\i robux.sql
update stock_private.balance set total=1 where product='RBX-USER-100';
\i robux-sync.sql
\i robux-sync.sql
\i robux-sync-check.sql
set fixture.staff='no';
do $$
declare pid text:='RBX-USER-100'; refused boolean;
begin
 assert (select count(*) from stock_private.robux_quotes)=13;
 assert not exists(select from public.kez_robux_stock());
 refused:=false;
 begin perform public.kez_robux_confirm(100,4773,2);
 exception when others then refused:=sqlerrm='MFA staff required';end;
 assert refused;
 perform set_config('fixture.staff','yes',true);
 assert public.kez_robux_confirm(100,5322,2)->>'open'='true';
 assert public.kez_robux_confirm(200,9000,1)->>'open'='true';
 insert into public.orders(item_id,game,customer_name,unit_price,quantity,inventory_state) values(pid,'Robux Via Username','Tester',55,1,'held');
 perform stock_private.move(pid,'reserve',1,'fixture','checkout');
 assert (select available from public.kez_robux_stock() where product=pid)=1;
 for i in 1..4 loop
  if i=1 then perform public.kez_robux_confirm(100,5323,20);
  elsif i=2 then perform public.kez_robux_confirm(100,5400,10);
  elsif i=3 then perform public.kez_robux_confirm(100,4773,0);
  else
   perform public.kez_robux_confirm(100,4700,10);
   update stock_private.robux_quotes set expires=now() where product=pid;
  end if;
  refused:=false;
  begin
   insert into public.orders(item_id,game,customer_name,unit_price,quantity,inventory_state) values(pid,'Robux Via Username','Tester',55,1,'held');
  exception when others then refused:=sqlerrm='Robux package unavailable';end;
  assert refused;
  assert (select held from stock_private.balance where product=pid)=1;
  assert (select available from public.kez_robux_stock() where product='RBX-USER-200')=1;
 end loop;
 perform stock_private.move(pid,'sale',1,'fixture','fixture');
 assert (select packs from stock_private.robux_quotes where product=pid)=9;
end $$;
