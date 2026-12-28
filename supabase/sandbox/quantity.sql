-- Only after sandbox/staff.sql. Shares the checkout lock and expiry logic.
begin;
create function public.kez_lab_quantity(desired int default null, expected int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p inventory_lab.product; held int; problem text;
begin
 perform public.kez_lab_staff('list');
 select * into strict p from inventory_lab.product where id=1 for update;
 held:=p.units-(public.kez_lab_run(p.ticket,'stock',null,null)->>'available')::int;
 if desired is not null then
   if desired not between 0 and 5 then problem:='Enter 0 to 5 units.';
   elsif expected is distinct from p.units then problem:='Stock changed. Review the new total.';
   elsif desired<held then problem:='Cannot reduce below reserved units.';
   else
     update inventory_lab.product set units=desired where id=1;
     p.units:=desired;
   end if;
 end if;
 return jsonb_build_object('total',p.units,'reserved',held,'available',p.units-held,'problem',problem);
end $$;
revoke all on function public.kez_lab_quantity(int,int) from public,anon;
grant execute on function public.kez_lab_quantity(int,int) to authenticated;
commit;
