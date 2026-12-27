-- Empty local fixture only. Includes support, customer RLS and email suites.
\ir email-db.sql
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); flag text;
begin
  assert not has_function_privilege('authenticated','mail_private.adopt_legacy(bigint,uuid)','execute');
  assert not has_function_privilege('anon','mail_private.adopt_legacy(bigint,uuid)','execute');
  insert into public.users(id,email) values (91,'A@example.invalid'),(92,'a@example.invalid'),(93,'b@example.invalid');
  insert into public.orders(order_id,user_id) values ('OLD-A','91'),('OLD-A2','91'),('OLD-B','93'),('GUEST',null);
  insert into auth.users(id,email,raw_app_meta_data) values(a,'a@example.invalid','{}'),(b,'b@example.invalid','{}');
  begin perform mail_private.adopt_legacy(91,a); assert false;
    exception when raise_exception then assert sqlerrm='Ambiguous legacy identity'; end;
  update public.users set email='other@example.invalid' where id=92;
  begin perform mail_private.adopt_legacy(91,a); assert false;
    exception when raise_exception then assert sqlerrm='Verified customer required'; end;
  update auth.users set email_confirmed_at=now() where id in (a,b);
  foreach flag in array array['store_admin','support_admin'] loop
    update auth.users set raw_app_meta_data=jsonb_build_object(flag,true) where id=a;
    begin perform mail_private.adopt_legacy(91,a); assert false;
      exception when raise_exception then assert sqlerrm='Verified customer required'; end;
  end loop;
  update auth.users set raw_app_meta_data='{}' where id=a;
  assert mail_private.adopt_legacy(91,a)=2;
  assert mail_private.adopt_legacy(93,b)=1;
  begin perform mail_private.adopt_legacy(91,a); assert false;
    exception when unique_violation then null; end;
  assert jsonb_array_length(public.support_action('history','customer:'||a,'{}'))=2;
  assert public.support_action('history','customer:'||b,'{}')->0->>'order_id'='OLD-B';
  assert (select count(*) from mail_private.owners where customer in (a,b))=3;
end $$;
rollback;
