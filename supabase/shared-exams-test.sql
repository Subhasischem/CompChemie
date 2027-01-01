-- Synthetic test only. No invitations, transactions, or enrolments persist.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); q uuid:=gen_random_uuid(); t uuid; other_t uuid;
 monday date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 code text; sub text; r record; payload jsonb; prev timestamptz; sess uuid; first_row jsonb; weekdate date;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values
 (a,now(),'{}'),(s,now(),'{"cc_portal":"student"}'),(q,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins values(a);
 assert not has_table_privilege('authenticated','public.cc_exam_places','select');
 assert not has_function_privilege('anon','public.cc_exam_confirm(uuid,text,text,timestamptz,text)','execute');
 assert not has_function_privilege('authenticated','public.cc_exam_readiness(text,text,uuid)','execute');
 foreach code in array array['neet-wb','neet-cb','neet-ic','jee-wb','jee-cb','jee-ic'] loop
  begin perform public.cc_exam_info(code,'11');raise exception 'old exam code accepted';exception when invalid_parameter_value then null;end;
  assert not exists(select from public.cc_program_slots(code,monday));
 end loop;
 assert public.cc_exam_info('neet','11')->>'state'='soon';
 perform set_config('request.jwt.claim.sub',s::text,true);
 begin perform public.cc_exam_action('neet','11','reserve');raise exception 'premature payment';
 exception when sqlstate 'P3201' then null;end;
 begin perform public.cc_exam_confirm(s,'neet','11',now(),'UTR14991');raise exception 'self approval';
 exception when insufficient_privilege then null;end;
 assert public.cc_exam_action('neet','11','join')->>'waiting'='true';
 perform set_config('request.jwt.claim.sub',a::text,true);
 foreach code in array array['neet','jee'] loop
  sub:=case when code ='neet' then 'Biology' else 'Mathematics' end;
  assert jsonb_array_length(public.cc_batch_week(code,monday))=30;
  assert (select count(*) from public.cc_program_slots(code,monday) where grade in ('11','12') and
   extract(isodow from starts at time zone 'Asia/Kolkata') between 1 and 5
   and subject=case extract(hour from starts at time zone 'Asia/Kolkata') when 17 then 'Physics' when 18 then 'Chemistry' when 19 then sub end)=30;
  assert (select count(distinct (grade,starts)) from public.cc_program_slots(code,monday))=30;
 end loop;
 foreach code in array array['wb','cb','ic'] loop
  assert jsonb_array_length(public.cc_batch_week(code,monday))=140;
 end loop;
 begin perform public.cc_save_managed(array['jee'],null,null,'student','Invalid subject',array[12],array['Physics','Chemistry','Biology'],false);
 raise exception 'JEE allowed Biology';exception when check_violation or invalid_parameter_value then null;end;
 t:=public.cc_save_managed(array['wb'],null,null,'teacher','Science teacher',array[11,12],array['Physics','Chemistry','Biology','Mathematics'],false);
 other_t:=public.cc_save_managed(array['cb'],null,null,'teacher','Second teacher',array[11,12],array['Physics','Chemistry','Biology','Mathematics'],false);
 assert exists(select from public.cc_batch_choices('neet','11','Physics',now(),60,null) where id=t);
 assert exists(select from public.cc_batch_choices('neet','11','Physics',now(),60,null) where id=other_t);
 assert not exists(select from public.cc_batch_choices('wb','11','Physics',now(),60,null) where id=other_t);
 for r in select d,b.*,dense_rank() over(order by b.subject) ord from unnest(array[monday,monday+7]) d
 cross join lateral public.cc_program_slots('neet',d) b where b.grade='11' and b.starts>now() and b.starts<=now()+interval '7 days' loop
  payload:=jsonb_build_object('grade','11','subject',r.subject,'teacher',t,'starts',r.starts,
    'meet','https://meet.google.com/abc-defg-aa'||chr(97+r.ord::int));
  perform public.cc_staff_week('neet',r.d,jsonb_build_array(payload));
  if r.subject='Physics' then first_row:=payload;weekdate:=r.d;end if;
 end loop;
 begin perform public.cc_staff_week('jee',weekdate,jsonb_build_array(first_row));
  raise exception 'same teacher';exception when exclusion_violation then null;end;
 begin perform public.cc_staff_week('jee',weekdate,jsonb_build_array(first_row||jsonb_build_object('teacher',other_t)));
  raise exception 'reused room';exception when invalid_parameter_value then null;end;
 perform public.cc_staff_week('jee',weekdate,jsonb_build_array(first_row||jsonb_build_object('teacher',other_t,'meet','https://meet.google.com/xyz-abcd-bbb')));
 assert public.cc_exam_readiness('neet','11',null)='available';
 assert public.cc_exam_readiness('neet','12',null)='soon';
 assert public.cc_exam_readiness('jee','12',null)='soon';
 assert public.cc_exam_readiness('jee','11',null)='soon';
 for i in 1..29 loop
  perform public.cc_save_managed(array['neet'],null,null,'student','Free '||i,array[11],array['Physics','Chemistry','Biology'],false);
 end loop;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_exam_action('neet','11','reserve')->>'held_until' is not null;
 assert not exists(select from public.cc_weekly_schedule());
 perform set_config('request.jwt.claim.sub',q::text,true);
 assert public.cc_exam_info('neet','11')->>'state'='full';
 assert public.cc_exam_action('neet','11','join')->>'waiting'='true';
 perform set_config('request.jwt.claim.sub',a::text,true);
 select updated_at into prev from public.cc_exam_places where person=s;
 perform public.cc_exam_confirm(s,'neet','11',prev,'UTR14991');
 assert exists(select from public.cc_studio_payments where member_id=s and amount=1499 and plan='neet' and board is null and track='11');
 assert public.cc_exam_count('neet','11',null)=30;
 begin perform public.cc_save_managed(array['neet'],null,null,'student','Over cap',array[11],array['Physics','Chemistry','Biology'],false);
 raise exception 'managed student bypassed cap';exception when sqlstate 'P3201' then null;end;
 assert (select count(*) from public.cc_student_register sr join public.cc_weekly_sessions w on w.id=sr.slot where w.board='neet' and w.grade='11')=450;
 assert not exists(select from public.cc_student_register sr join public.cc_weekly_sessions w on w.id=sr.slot where w.board='jee');
 assert public.cc_plan_readiness('ic','11',null,s)='conflict';
 assert public.cc_exam_count('jee','11',null)=0;
 assert public.cc_exam_count('jee','12',null)=0;
 assert public.cc_exam_count('neet','12',null)=0;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_exam_info()->>'expires_at' is not null;
 assert (select count(*) from public.cc_weekly_schedule())=15;
 assert (select bool_and(board='neet' and grade='11' and minutes=60) from public.cc_weekly_schedule());
 assert public.cc_paid_track() is null;
 assert public.cc_exam_info('jee','11')->>'state'='conflict';
 perform public.cc_exam_action('neet','11','reserve');
 perform set_config('request.jwt.claim.sub',a::text,true);
 select updated_at into prev from public.cc_exam_places where person=s;
 begin perform public.cc_exam_confirm(s,'neet','11',prev,'UTR14991');raise exception 'duplicate payment';
 exception when unique_violation then null;end;
 perform public.cc_exam_confirm(s,'neet','11',prev,'UTR14992');
 assert exists(select from public.cc_exam_places where person=s and expires_at>now()+interval '54 days');
 select id into sess from public.cc_weekly_sessions where board='neet' limit 1;
 perform public.cc_cancel_weekly(sess);
 assert public.cc_exam_readiness('neet','11',s)='soon';
 perform public.cc_exam_revoke(s,(select updated_at from public.cc_exam_places where person=s));
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert not exists(select from public.cc_weekly_schedule());
 raise notice 'PASS 4 all-board exam batches, 60 weekly classes, separate rooms, 30-seat cap, payment, renewal, cancellation and revocation';
end $$;
rollback;
