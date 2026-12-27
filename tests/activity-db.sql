\ir stock-db.sql
\ir ../supabase/migrations/20261231000000_activity.sql
begin;
do $$
declare staff text:=auth.uid()::text; buyer text:='00000000-0000-0000-0000-000000000008';code text; th uuid;
begin
 assert not has_function_privilege('anon','public.kez_inbox(boolean,bigint)','execute');
 assert not has_schema_privilege('authenticated','activity_private','usage');
 perform set_config('test.uid',buyer,true);
 code:=public.support_action('checkout','customer:'||buyer,jsonb_build_object('item','widget','payment','GCash','quantity',8,'unitPrice',6,'request',gen_random_uuid()))->>'code';
 assert code is not null;
 perform public.kez_payment(code,'submitted');
 perform public.kez_payment(code,'submitted');
 assert public.kez_inbox()->>'count'='2';
 assert public.kez_inbox(false,0)->>'count'='0';
 begin perform public.kez_inbox(true);raise exception 'leak';exception when others then assert sqlerrm='Access denied';end;
 begin perform public.kez_notes(code,'private');raise exception 'leak';exception when others then assert sqlerrm='Staff required';end;
 insert into support_private.threads(owner_hash) values('customer:'||buyer) returning id into th;
 insert into support_private.posts(thread,actor,body) values(th,'admin','private content');
 assert public.kez_inbox()->>'count'='1';
 assert public.kez_inbox()::text not like '%private content%';
 perform set_config('test.uid',staff,true);
 assert public.kez_inbox()->>'count'='0';
 assert public.kez_inbox(true)->>'count'='3';
 assert public.kez_notes(code,'private')='private';
 perform public.kez_payment(code,'verified');
 update public.orders set status='Completed' where order_id=code;
 assert public.kez_store_metrics()->>'revenue'='48';
 assert jsonb_array_length(public.kez_customers('user@'))=1;
 perform set_config('test.uid',buyer,true);
 assert jsonb_array_length(public.kez_activity(code))=4;
 assert public.kez_inbox()->>'count'='3';
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
 assert public.kez_activity(code)='[]'::jsonb;
end $$;
rollback;
