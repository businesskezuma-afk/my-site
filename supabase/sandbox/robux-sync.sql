-- Development sandbox only, after robux.sql. Preserve holds and the movement ledger.
begin;
set local lock_timeout='4s';
create or replace function stock_private.robux_reconcile(pid text)
returns void language plpgsql security definer set search_path='' as $$
declare b stock_private.balance; cap integer;
begin
 select * into strict b from stock_private.balance where product=pid for update;
 select case when expires>clock_timestamp() and stock_private.robux_profitable(cost,units)
             then packs else 0 end into strict cap
 from stock_private.robux_quotes where product=pid;
 -- Supplier changes may reduce sellable stock but must never release a live hold.
 cap:=greatest(b.held,cap);
 if b.total>cap then
   perform stock_private.move(pid,'adjust',cap-b.total,null,'system','Robux supplier cap');
 end if;
end $$;
revoke all on function stock_private.robux_reconcile(text) from public,anon,authenticated;

create or replace function stock_private.robux_sync_move()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform stock_private.robux_reconcile(new.product);
 return new;
end $$;
revoke all on function stock_private.robux_sync_move() from public,anon,authenticated;
-- Runs after robux_sale (alphabetical order). A corrective negative adjustment
-- never fires this trigger again. Ordinary listings are unaffected.
drop trigger if exists robux_sync_move on stock_private.moves;
create trigger robux_sync_move after insert on stock_private.moves for each row
 when (new.product like 'RBX-USER-%' and
       (new.kind in ('release','expire','sale','return','restock','initial')
        or (new.kind='adjust' and new.units>0)))
 execute function stock_private.robux_sync_move();

-- Older clients read only this RPC. Expired confirmations must also disappear
-- from available stock when there is no movement to trigger reconciliation.
create or replace function public.kez_stock()
returns table(product text,available integer,low boolean,minutes integer)
language sql stable security definer set search_path='' as $$
 select b.product,x.qty,x.qty<=b.threshold,b.minutes
 from stock_private.balance b join public.accounts a on a.id=b.product
 left join stock_private.robux_quotes q on q.product=b.product
 cross join lateral (select case
   when b.product not like 'RBX-USER-%' then b.total-b.held
   when q.expires>statement_timestamp() and stock_private.robux_profitable(q.cost,q.units)
    and a.price=q.units*0.55 and a.game='Robux Via Username'
   then greatest(0,least(q.packs,b.total)-b.held)
   else 0 end qty) x
 where a.status='Available' and lower(trim(a.listing_type))='item';
$$;
select stock_private.robux_reconcile(product) from stock_private.robux_quotes order by product;
commit;
