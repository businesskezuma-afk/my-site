\ir lab.sql
\ir ../supabase/sandbox/staff.sql
\ir ../supabase/sandbox/catalog.sql
\ir ../supabase/sandbox/payment.sql
\ir ../supabase/sandbox/payment-status.sql
\ir ../supabase/sandbox/payment-repeat.sql
do $$
declare k uuid:=gen_random_uuid();t uuid;u uuid:=gen_random_uuid();r jsonb;
begin
 select ticket into t from inventory_lab.product;
 perform set_config('test.uid',u::text,true);
 insert into auth.users(id,email_confirmed_at) values(u,now()) on conflict do nothing;
 assert not has_function_privilege('anon','public.kez_lab_payment_status(uuid,text)','execute');
 begin perform public.kez_lab_payment_status(k,'LAB-GEM');raise exception 'unexpected access';exception when others then assert sqlerrm='Staff access denied';end;
 insert into inventory_lab.staff values(u,now()+interval '2 minutes');
 assert not has_function_privilege('anon','public.kez_lab_base(text,uuid,text,uuid,int,int)','execute');
 r:=public.kez_lab_catalog('checkout',t,'LAB-GEM',k,3);
 assert r->>'available'='17';
 assert public.kez_lab_payment_status(k,'LAB-GEM')='active';
 assert public.kez_lab_payment_status(k,'LAB-KEY') is null;
 begin perform public.kez_lab_catalog('verify',null,'LAB-GEM',k);raise exception 'premature';exception when others then assert sqlerrm='No report';end;
 assert public.kez_lab_catalog('report',t,'LAB-GEM',k)->>'state'='submitted';
 assert public.kez_lab_catalog('verify',null,'LAB-GEM',k)='"verified"'::jsonb;
 assert public.kez_lab_catalog('verify',null,'LAB-GEM',k)='"already_verified"'::jsonb;
 begin perform public.kez_lab_catalog('reject',null,'LAB-GEM',k);raise exception 'unexpected cancellation';exception when others then assert sqlerrm='Inactive';end;
 assert public.kez_lab_payment_status(k,'LAB-GEM')='verified';
 assert public.kez_lab_catalog('cancel',t,'LAB-GEM',k)->>'state'='verified';
 assert (select units=17 and reserved=0 and available=17 from inventory_lab.balances where id='LAB-GEM');
 k:=gen_random_uuid();
 perform public.kez_lab_catalog('checkout',t,'LAB-ITEM',k,2);
 perform public.kez_lab_catalog('reject',null,'LAB-ITEM',k);
 assert public.kez_lab_payment_status(k,'LAB-ITEM')='cancelled';
 k:=gen_random_uuid();
 perform public.kez_lab_catalog('checkout',t,'LAB-ITEM',k,2);
 update inventory_lab.reservations set deadline=now()-interval '1 second' where rid=k;
 assert public.kez_lab_payment_status(k,'LAB-ITEM')='expired';
 assert (select units=12 and reserved=0 and available=12 from inventory_lab.balances where id='LAB-ITEM');
end $$;
