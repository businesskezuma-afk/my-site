-- Use only in disposable local or development sandbox sessions.
begin;
do $$
declare p text:='RBX-USER-100'; k text; tag text:=gen_random_uuid()::text;
begin
 if not exists(select from stock_private.balance where product=p and held=0 and total=0 for update)
 then raise exception 'Expected closed fixture with no remaining stock';end if;
 foreach k in array array['release','expire'] loop
   update stock_private.robux_quotes set packs=3,cost=4773,expires=clock_timestamp()+interval '5 minutes' where product=p;
   perform stock_private.move(p,'adjust',3,null,'fixture');
   perform stock_private.move(p,'reserve',2,tag||k,'fixture');
   update stock_private.robux_quotes set packs=0 where product=p;
   perform stock_private.move(p,'adjust',-1,null,'fixture');
   perform stock_private.move(p,k,1,tag||k,'fixture');
   assert (select total=1 and held=1 from stock_private.balance where product=p);
   assert (select available=0 from public.kez_stock() where product=p);
   perform stock_private.move(p,k,1,tag||k||'2','fixture');
   assert (select total=0 and held=0 from stock_private.balance where product=p);
   perform stock_private.move(p,'return',1,tag||k,'fixture');
   assert (select total=0 from stock_private.balance where product=p);
 end loop;
 update stock_private.robux_quotes set packs=2,cost=4773 where product=p;
 perform stock_private.move(p,'adjust',2,null,'fixture');
 perform stock_private.move(p,'reserve',1,tag,'fixture');
 perform stock_private.move(p,'release',1,tag,'fixture');
 assert (select available=2 from public.kez_stock() where product=p);
 update stock_private.robux_quotes set expires=now() where product=p;
 assert (select available=0 from public.kez_stock() where product=p);
end $$;
rollback;
