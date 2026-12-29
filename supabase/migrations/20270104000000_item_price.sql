-- Upgrade the inner stock handler while preserving review and payment wrappers.
begin;
create or replace function stock_private.item_amount(raw_price text) returns numeric
language sql immutable strict set search_path='' as $$
 select case when length(raw_price)<=128 and btrim(raw_price) ~ '^[0-9]+([.][0-9]+)?$'
             then btrim(raw_price)::numeric end
$$;
revoke all on function stock_private.item_amount(text) from public,anon,authenticated,service_role;

create or replace function public.kez_before_reviews(op text,principal text,arg jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.accounts; b stock_private.balance; o public.orders; rid uuid; n int; result jsonb; until_at timestamptz; unit_amount numeric;
begin
 if op='history' then
  return coalesce((select jsonb_agg(x) from (select o1.order_id,o1.game,o1.price,o1.payment_method,o1.status,o1.item_id,
    o1.quantity,o1.unit_price,o1.inventory_state,o1.reserved_until,o1.date_added,o1.placed_at,m.payment
    from public.orders o1 join support_private.receipts r on r.order_pk=o1.id left join mail_private.owners m on m.order_pk=o1.id
    where r.owner_hash=principal and r.expires>now() order by o1.placed_at desc nulls last,o1.date_added desc limit 100)x),'[]');
 end if;
 if op<>'checkout' then return public.kez_original_action(op,principal,arg);end if;
 rid:=(arg->>'request')::uuid;
 if rid is null or principal is null then raise exception 'Request required';end if;
 perform pg_advisory_xact_lock(hashtextextended(principal,0));
 select ord.* into o from public.orders ord join stock_private.attempts t on t.code=ord.order_id where t.owner_key=principal and t.request_id=rid;
 if found then return jsonb_build_object('code',o.order_id,'quantity',o.quantity,'total',o.price,'expires',o.reserved_until,'state',o.inventory_state);end if;
 select r.result into result from support_private.requests r where r.principal=$2 and r.request_id=rid;
 if found then return result;end if;
 select * into a from public.accounts where id=arg->>'item' and status='Available' for share;
 if not found then return '{"error":"unavailable"}'; end if;
 if lower(trim(a.listing_type)) is distinct from 'item' then
   if coalesce(arg->>'quantity','1')<>'1' then return '{"error":"quantity"}';end if;
   return public.kez_original_action(op,principal,arg);
 end if;
 unit_amount:=stock_private.item_amount(a.price::text);
 if coalesce(arg->>'quantity','')!~'^[1-9][0-9]{0,6}$' or unit_amount is null
    or stock_private.item_amount(arg->>'unitPrice') is distinct from unit_amount or coalesce(arg->>'payment','') not in ('GCash','MariBank')
    or arg ? 'discount' then return '{"error":"invalid"}';end if;
 n:=(arg->>'quantity')::integer;
 if (select count(*) from public.orders z join support_private.receipts r on r.order_pk=z.id
     where r.owner_hash=principal and z.inventory_state='held')>=3 then return '{"error":"limit"}';end if;
 select * into b from stock_private.balance where product=a.id for update;
 if not found or n>b.total-b.held then return '{"error":"unavailable"}';end if;
 until_at:=clock_timestamp()+make_interval(mins=>b.minutes);
 insert into public.orders(order_id,customer_name,contact_info,item_id,game,price,payment_method,status,date_added,
   quantity,unit_price,reserved_until,inventory_state,placed_at)
 values('ORD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),arg->>'name',arg->>'contact',a.id,a.game,
   '₱'||(unit_amount*n)::text,arg->>'payment','Processing',current_date,n,unit_amount,until_at,'held',clock_timestamp()) returning * into o;
 perform stock_private.move(a.id,'reserve',n,o.order_id,'checkout');
 insert into support_private.receipts(order_pk,owner_hash) values(o.id,principal);
 insert into stock_private.attempts values(principal,rid,o.order_id);
 return jsonb_build_object('code',o.order_id,'total',o.price,'quantity',n,'expires',until_at,'state','held');
end $$;
revoke all on function public.kez_before_reviews(text,text,jsonb) from public,anon,authenticated,service_role;
commit;
