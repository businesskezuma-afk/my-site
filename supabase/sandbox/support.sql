-- Integration Preview only. No store roles, email workflow or general checkout.
begin;
create or replace function public.kez_lab_reviews() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'customer_name','Sandbox buyer','rating',v.rating,
 'item_id',v.item_id,'game',v.game,'feedback',v.feedback,'date_added',v.date_added,'verified',true) order by v.id desc),'[]')
 from public.vouches v join public.orders o on o.order_id=v.order_code and o.item_id='LAB-REVIEW'
 where v.status='Approved' and o.status='Completed' and o.order_id like 'ORD-LAB%'
$$;
create or replace function public.kez_lab_support(ticket_in uuid,op text,principal text,arg jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who text:='lab:'||principal; item public.orders;
begin
 if not exists(select from inventory_lab.product where ticket=ticket_in and expires>now()) then raise exception 'Expired';end if;
 if op='limit' then return public.support_action('limit',who,arg);end if;
 if principal like 'staff:%' then
  if principal is distinct from 'staff:'||auth.uid()::text then raise exception 'Denied';end if;
  perform public.kez_lab_staff('list');
  if op='list' then
   return coalesce((select jsonb_agg(x) from (select id,mode,updated_at from support_private.threads where owner_hash like 'lab:%' order by updated_at desc limit 50)x),'[]');
  end if;
  if op in ('read','human','reply','archive') and exists(select from support_private.threads where id=(arg->>'thread')::uuid and owner_hash like 'lab:%') then
   return public.support_action(op,principal,arg);
  end if;
 elsif principal ~ '^[0-9a-f]{64}$' then
  if op in ('send','human','read','finish') then return public.support_action(op,who,arg);end if;
  if op='history' then
   return coalesce((select jsonb_agg(jsonb_build_object('order_id',o.order_id,'item_id',o.item_id,'status',o.status,'price',o.price))
   from public.orders o join support_private.receipts r on r.order_pk=o.id
   where r.owner_hash=who and r.expires>now() and o.item_id='LAB-REVIEW' and o.order_id like 'ORD-LAB%'),'[]');
  end if;
  if op='review' then
   select o.* into item from public.orders o join support_private.receipts r on r.order_pk=o.id
    where r.owner_hash=who and r.expires>now() and o.status='Completed' and o.order_id=arg->>'code'
    and o.item_id='LAB-REVIEW' and o.order_id like 'ORD-LAB%' for update of o;
   if not found or exists(select from public.vouches where order_code=item.order_id)
    or coalesce(arg->>'rating','')!~'^[1-5]$' or coalesce(length(trim(arg->>'name')),0) not between 1 and 70
    or coalesce(length(trim(arg->>'feedback')),0) not between 1 and 2000 then return '{"error":"invalid"}';end if;
   insert into public.vouches(order_code,customer_name,rating,feedback,game,item_id,status,date_added,price)
   values(item.order_id,trim(arg->>'name'),(arg->>'rating')::integer,trim(arg->>'feedback'),item.game,item.item_id,'Pending',current_date,item.price::numeric);
   return '{"ok":true}';
  end if;
 end if;
 raise exception 'Denied';
end $$;
revoke all on function public.kez_lab_support(uuid,text,text,jsonb),public.kez_lab_reviews() from public;
grant execute on function public.kez_lab_support(uuid,text,text,jsonb),public.kez_lab_reviews() to anon,authenticated;
notify pgrst,'reload schema';
commit;
