\ir controls-db.sql
\ir ../supabase/sandbox/inventory.sql
do $$
declare t uuid; r uuid:=gen_random_uuid(); n int;
begin
 select count(*) into n from mail_private.outbox;
 select ticket into t from inventory_lab.product;
 assert public.kez_lab_run(t,'checkout',r,2)->>'available'='3';
 assert public.kez_lab_run(t,'checkout',r,2)->>'available'='3';
 assert public.kez_lab_run(t,'checkout',gen_random_uuid(),4)->>'error'='unavailable';
 assert public.kez_lab_run(t,'cancel',r,2)->>'available'='5';
 assert not public.kez_lab_path('other.webp');
 assert (select count(*) from mail_private.outbox)=n;
end $$;
\ir ../supabase/sandbox/storefront.sql
do $$
declare p inventory_lab.product; k uuid; id uuid:=gen_random_uuid(); n int; r jsonb;
begin
 select * into p from inventory_lab.product;
 select count(*) into n from mail_private.outbox;
 begin perform public.kez_lab_store(gen_random_uuid(),'stock');raise exception 'open';exception when others then assert sqlerrm='Lab access denied';end;
 begin perform public.kez_lab_store(p.ticket,'prepare');raise exception 'open';exception when others then assert sqlerrm='Upload denied';end;
 k:=(public.kez_lab_store(p.ticket,'prepare',null,null,p.uploader)->>'key')::uuid;
 begin perform public.kez_lab_store(p.ticket,'publish',k,null,p.uploader);raise exception 'missing';exception when others then assert sqlerrm='Upload unavailable';end;
 insert into storage.objects(bucket_id,name) values('kez-inventory-lab',k::text||'.webp');
 assert public.kez_lab_store(p.ticket,'publish',k,null,p.uploader)->>'image'=k::text;
 r:=public.kez_lab_store(p.ticket,'checkout',id,2);
 assert not r?'path' and r->>'available'='3' and r->>'quantity'='2' and r->>'expires' is not null;
 assert public.kez_lab_store(p.ticket,'checkout',id,2)->>'available'='3';
 begin perform public.kez_lab_store(p.ticket,'checkout',id,3);raise exception 'changed';exception when others then assert sqlerrm='Request mismatch';end;
 update inventory_lab.holds set deadline=now()-interval '1 second' where request_id=id;
 r:=public.kez_lab_store(p.ticket,'stock',id);
 assert r->>'available'='5' and r->>'state'='expired';
 assert (select count(*) from mail_private.outbox)=n;
end $$;
