-- Isolated fixture with a verified MFA session, never a shared database.
begin;
alter table public.accounts add column fighting_style text,add column "adminPanel" text;
update public.accounts set fighting_style='Legacy', "adminPanel"='false' where id='DG-test';
commit;
\ir ../supabase/migrations/20270105000000_item_fields.sql
begin;
set local role authenticated;
do $$
declare details jsonb:='{"fightingStyle":"Water","permanentFruit":"Red","gamepass":"Fast","adminpanel":"true","moneyPerSecond":"99","mcAccess":"Full","mcPlatform":"Java","mcRank":"A","mcCapes":"Test","dgPlatform":"QA","dgInclusions":"Demo"}';
base jsonb:='{"id":"QA-item-fields","game":"Blox Fruits","listing_type":"Item","account":"QA","status":"Available","price":12,"listed_at":"2000-01-01"}';
begin
 assert (select "fightingStyle"='Legacy' and adminpanel='false' from public.accounts where id='DG-test');
 perform public.kez_save_item(base||details,false,10,2,5,null,'test');
 assert (select to_jsonb(a) @> details and listed_at>'2001-01-01' from public.accounts a where id='QA-item-fields');
 perform public.kez_save_item(base||'{"fightingStyle":"Fire"}',true,9,2,5,10,'edit');
 assert (select to_jsonb(a) @> (details||'{"fightingStyle":"Fire"}') from public.accounts a where id='QA-item-fields');
 assert (select available=9 from public.kez_stock() where product='QA-item-fields');
 assert jsonb_typeof(public.kez_store_metrics())='object';
 assert public.kez_payment_states(array['missing'])='{}'::jsonb;
 perform public.kez_inbox(true,null);
 perform public.kez_customers('QA');
 perform public.kez_save_controls((public.kez_controls()->>'revision')::bigint,'Sandbox','test.store',true,false,2,10);
 assert public.kez_controls()->>'notice'='Sandbox';
end $$;
rollback;
