-- Inventory Preview only. Apply after payment.sql.
begin;
create or replace function public.kez_lab_payment_status(order_ref uuid, item_ref text)
returns text language plpgsql security definer set search_path='' as $$
begin
 perform public.kez_lab_staff('list');
 return (select case when verified_at is not null then 'verified'
   when cancelled then 'cancelled'
   when deadline<=clock_timestamp() then 'expired'
   else 'active' end from inventory_lab.reservations
   where rid=order_ref and sku=item_ref);
end $$;
revoke all on function public.kez_lab_payment_status(uuid,text) from public,anon;
grant execute on function public.kez_lab_payment_status(uuid,text) to authenticated;
commit;
