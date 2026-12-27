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
