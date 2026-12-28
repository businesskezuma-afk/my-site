\ir stock-db.sql
\ir ../supabase/migrations/20261231000000_activity.sql
alter table public.vouches add column game text,add column item_id text,add column date_added date,add column price numeric,add column image_url text;
\ir ../supabase/migrations/20270101000000_reviews.sql
begin;
do $$
declare staff text:=auth.uid()::text; buyer text:='00000000-0000-0000-0000-000000000008';code text; th uuid; req uuid:=gen_random_uuid();
begin
 assert not has_function_privilege('anon','public.kez_inbox(boolean,bigint)','execute');
 assert not has_schema_privilege('authenticated','activity_private','usage');
 perform set_config('test.uid',buyer,true);
 code:=public.support_action('checkout','customer:'||buyer,jsonb_build_object('item','widget','payment','GCash','quantity',8,'unitPrice',6,'request',req))->>'code';
 assert code is not null;
 insert into public.settings(key,value) values('shop_status','offline') on conflict(key) do update set value='offline';
 assert public.support_action('checkout','customer:'||buyer,jsonb_build_object('item','widget','payment','GCash','quantity',8,'unitPrice',6,'request',req))->>'code'=code;
 assert public.support_action('checkout','customer:'||buyer,jsonb_build_object('item','widget','request',gen_random_uuid()))->>'error'='offline';
 update public.settings set value='online' where key='shop_status';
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
 assert public.support_action('review','intruder',jsonb_build_object('code',code,'name','Sample','rating',2,'feedback','Test'))?'error';
 assert public.support_action('review','customer:'||buyer,jsonb_build_object('code',code,'name','Sample','rating',2,'feedback','Test'))?'ok';
 assert public.support_action('review','customer:'||buyer,jsonb_build_object('code',code,'name','Sample','rating',2,'feedback','Test'))?'error';
 assert not has_column_privilege('anon','public.vouches','order_code','insert');
 assert not has_column_privilege('authenticated','public.vouches','status','update');
 perform public.kez_moderate((select id::text from public.vouches where order_code=code),'approve');
 assert exists(select from jsonb_array_elements(public.kez_reviews()) v where v->>'verified'='true' and v->>'rating'='2' and not v?'order_code');
 perform public.kez_moderate((select id::text from public.vouches where order_code=code),'archive','privacy');
 assert not exists(select from jsonb_array_elements(public.kez_reviews()) v where v->>'verified'='true');
 assert public.kez_store_metrics()->>'revenue'='48';
 assert jsonb_array_length(public.kez_customers('user@'))=1;
 perform set_config('test.uid',buyer,true);
 assert jsonb_array_length(public.kez_activity(code))=4;
 assert public.kez_inbox()->>'count'='3';
 perform set_config('test.uid','00000000-0000-0000-0000-000000000001',true);
 assert public.kez_activity(code)='[]'::jsonb;
end $$;
rollback;
