-- Disposable fixture only. Roll back all synthetic lessons and accounts.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); student_id uuid:=gen_random_uuid(); sub uuid:=gen_random_uuid();
 teachers uuid[]:='{}'; t uuid; d date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date+7;
 batch jsonb; item jsonb; target public.cc_weekly_sessions%rowtype; previous uuid;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(a,now(),'{}'),(student_id,now(),'{}');
 insert into public.cc_traffic_admins values(a);
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at,weekly_plan,board)
  values(student_id,true,'6',now()+interval '2 months','all','cb');
 for i in 1..8 loop
  t:=case when i=8 then sub else gen_random_uuid() end;
  teachers:=array_append(teachers,t);
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
   values(t,'t'||i||'@example.invalid',now(),'{"cc_portal":"teacher"}');
  perform set_config('request.jwt.claim.sub',t::text,true);
  perform public.cc_teacher_apply_cv(case when i=8 then 'Maths' else
   'Mathematics, English, Physics, Bengali, Chemistry, Hindi, Biology, History, Geography, Computer' end,
   'CBSE',case when i=8 then array[6] else array[6,7,8,9,10,11,12] end,array['Laptop'],
   '919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
  update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
  insert into public.cc_memberships(user_id,approved,paid_track,expires_at)
   values(t,true,'teacher',now()+interval '2 months');
  if i=8 then perform public.cc_set_whatsapp('919000000008',true);end if;
 end loop;
 assert not has_function_privilege('authenticated','public.cc_book_weekly(text,text,text,timestamptz,integer,text)','execute');
 assert not has_function_privilege('authenticated','public.cc_batch_choices(text,text,text,timestamptz,integer,uuid)','execute');
 assert not has_function_privilege('anon','public.cc_batch_week(text,date)','execute');
 begin perform public.cc_batch_week('cb',d);raise exception 'directory exposed';exception when insufficient_privilege then null;end;
 begin perform public.cc_staff_week('cb',d,'[]');raise exception 'non-admin booking';exception when insufficient_privilege then null;end;
 begin perform public.cc_mark_batch(null,null,'absent');raise exception 'non-admin attendance';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 batch:=public.cc_batch_week('cb',d);
 assert jsonb_array_length(batch)=140;
 assert jsonb_array_length(public.cc_batch_week('wb',d)->0->'choices')=0;
 assert jsonb_array_length(public.cc_batch_week('ic',d)->0->'choices')=0;
 assert not exists(select from jsonb_array_elements(batch) z where z->>'board' is distinct from 'cb');
 assert jsonb_array_length(batch->0->'choices')=8;
 assert jsonb_array_length(batch->1->'choices')=7;
 assert jsonb_array_length(batch->20->'choices')=7;
 select jsonb_agg(jsonb_build_object('grade',b.grade,'subject',b.subject,'starts',b.starts,'teacher',teachers[b.grade::int-5],
  'meet','https://meet.google.com/aa'||chr(97+b.grade::int)||'-abcd-aa'||chr(97+b.ord::int)) order by b.grade::int,b.starts)
 into batch from (select *, dense_rank() over(order by subject) ord from public.cc_batch_slots(d)) b;
 begin
  perform public.cc_staff_week('cb',d,jsonb_build_array(batch->0,jsonb_set(batch->20,'{teacher}',to_jsonb(teachers[1]))));
  raise exception 'accepted double booking';
 exception when exclusion_violation then null;end;
 assert not exists(select from public.cc_weekly_sessions where week_start=d);
 begin perform public.cc_staff_week('cb',d,jsonb_build_array((batch->0)-'starts'));
  raise exception 'ambiguous booking';exception when raise_exception then
   if sqlerrm<>'Unknown batch' then raise;end if;end;
 begin perform public.cc_book_weekly('cb','6','Mathematics',(batch->0->>'starts')::timestamptz,120,batch->0->>'meet');
  raise exception 'accepted two-hour class';exception when check_violation then null;end;
 assert public.cc_staff_week('cb',d,batch)=140;
 assert (select count(*) from public.cc_weekly_sessions where week_start=d)=140;
 assert (select count(distinct starts) from public.cc_weekly_sessions where week_start=d)=20;
 assert not exists(select from public.cc_weekly_sessions where week_start=d group by grade,subject
   having count(*)<>2 or count(distinct (starts at time zone 'Asia/Kolkata')::date)<>2 or sum(minutes)<>120);
 assert (select count(*) from public.cc_weekly_sessions where week_start=d and minutes=60)=140;
 assert jsonb_array_length(public.cc_batch_week('cb',d))=140;
 assert (public.cc_batch_week('cb',d+7)->0->>'prior_teacher')::uuid=teachers[1];
 select * into strict target from public.cc_weekly_sessions where grade='6' and subject='Mathematics' and week_start=d order by starts limit 1;
 begin perform public.cc_assign_lesson(teachers[1],student_id,6,'Clash',target.starts+interval '30 minutes',45,'');
  raise exception 'private conflict';exception when exclusion_violation then null;end;
 perform public.cc_assign_lesson(sub,student_id,6,'Private',target.starts,30,'');
 item:=(batch->0)||jsonb_build_object('teacher',sub,'version',target.revision,'substitute',true);
 begin perform public.cc_staff_week('cb',d,jsonb_build_array(item));raise exception 'batch conflict';
 exception when exclusion_violation then null;end;
 update public.cc_lessons set cancelled_at=now() where teacher=sub;
 assert public.cc_staff_week('cb',d,jsonb_build_array(item))=1;
 begin perform public.cc_staff_week('cb',d,jsonb_build_array(item));raise exception 'stale edit';
 exception when serialization_failure then null;end;
 assert (select user_id from public.cc_weekly_recipients(target.id))=sub;
 perform set_config('request.jwt.claim.sub',teachers[1]::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=19;
 perform set_config('request.jwt.claim.sub',student_id::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=20;
 assert (select count(*) from public.cc_weekly_schedule() where topic='Mathematics')=2;
 perform set_config('request.jwt.claim.sub',sub::text,true);
 assert (select id from public.cc_weekly_schedule())=target.id;
 perform set_config('request.jwt.claim.sub',a::text,true);
 select revision into previous from public.cc_weekly_sessions where id=target.id;
 assert public.cc_staff_week('cb',d,jsonb_build_array((batch->0)||jsonb_build_object('version',previous)))=1;
 assert not exists(select from public.cc_weekly_recipients(target.id));
 select revision into previous from public.cc_weekly_sessions where id=target.id;
 begin perform public.cc_mark_batch(target.id,previous,'present');raise exception 'early attendance';
 exception when serialization_failure then null;end;
 update public.cc_weekly_sessions set starts=now()-interval '5 minutes' where id=target.id;
 begin perform public.cc_mark_batch(target.id,previous,'completed');raise exception 'early finish';
 exception when serialization_failure then null;end;
 perform public.cc_mark_batch(target.id,previous,'present');
 update public.cc_weekly_sessions set starts=now()-interval '3 hours' where id=target.id returning revision into previous;
 perform public.cc_mark_batch(target.id,previous,'completed');
 assert exists(select from public.cc_weekly_sessions where id=target.id and recorded_by=a and attendance='completed');
 raise notice 'PASS twice weekly, 140 one-hour sessions, substitutes, privacy, conflicts and attendance';
end $$;
rollback;

-- The next two classes may span consecutive calendar weeks.
begin;
insert into public.cc_study_offers(grade) values(7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid(); t uuid; monday date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 r record; first_id uuid; first_week date; n int:=0; planned jsonb;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(a,now(),'{}');
 insert into public.cc_traffic_admins values(a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 t:=public.cc_save_managed(array['cb'],null,null,'teacher','Tutor',array[7],array(select subject from public.cc_subject_catalog() where grade='7'),false);
 for r in select d,b.*,dense_rank() over(order by b.subject) ord from unnest(array[monday,monday+7]) d
  cross join lateral public.cc_batch_slots(d) b where b.grade='7' and b.starts>now() and b.starts<=now()+interval '7 days'
  order by b.subject,b.starts loop
  n:=n+1;
  perform public.cc_staff_week('cb',r.d,jsonb_build_array(jsonb_build_object('grade','7','subject',r.subject,'teacher',t,
   'starts',r.starts,'meet','https://meet.google.com/abc-defg-aa'||chr(97+r.ord::int))));
  if n=1 then
   select id,week_start into first_id,first_week from public.cc_weekly_sessions where grade='7' and starts=r.starts;
  end if;
  if n%2=1 then
   assert public.cc_plan_readiness('cb','7',r.subject,null)='soon';
   assert public.cc_plan_readiness('cb','7',null,null)='soon';
  else
   assert public.cc_plan_readiness('cb','7',r.subject,null)='available';
  end if;
 end loop;
 assert n=20 and public.cc_plan_readiness('cb','7',null,null)='available';
 perform public.cc_cancel_weekly(first_id);
 assert public.cc_plan_readiness('cb','7',null,null)='soon';
 assert (select count(*) from public.cc_weekly_sessions where grade='7' and subject='Bengali' and cancelled_at is null)=1;
 planned:=public.cc_batch_week('cb',first_week);
 assert (select count(*) from jsonb_array_elements(planned) p where (p->>'cancelled')::boolean)=1;
 assert (select count(*) from public.cc_admission_rows('cb','7',null) where capacity=30)=10;
 raise notice 'PASS both dates required, single cancellation, shared capacity and twenty-class bundle';
end $$;
rollback;

begin;
insert into public.cc_study_offers(grade) values(7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
 monday date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 r record; t uuid; lead_id uuid; payload jsonb; code text; n int:=0;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data)
 values(a,now(),'{}'),(s,now(),'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins values(a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 foreach code in array array['cb','wb','ic'] loop
  assert jsonb_array_length(public.cc_batch_week(code,monday))=140;
  assert (select count(*) from generate_series(6,12) g cross join lateral public.cc_admission_rows(code,g::text,null) x where x.capacity=30)=70;
  t:=public.cc_save_managed(array['cb','wb','ic'],null,null,'teacher','Tutor '||code,array[7],array['Mathematics'],false);
  if code='cb' then lead_id:=t;end if;
  for r in select d,b.* from unnest(array[monday,monday+7]) d cross join lateral public.cc_batch_slots(d) b
   where b.grade='7' and b.subject='Mathematics' and b.starts>now() and b.starts<=now()+interval '7 days' loop
   payload:=jsonb_build_object('grade','7','subject',r.subject,'teacher',t,'starts',r.starts,'meet','https://meet.google.com/abc-defg-a'||code);
   if code<>'cb' then
    begin perform public.cc_staff_week(code,r.d,jsonb_build_array(payload||jsonb_build_object('teacher',lead_id)));
     raise exception 'double booking';exception when exclusion_violation then null;end;
    begin perform public.cc_staff_week(code,r.d,jsonb_build_array(payload||jsonb_build_object('meet','https://meet.google.com/abc-defg-acb')));
     raise exception 'room reuse';exception when invalid_parameter_value then null;end;
   end if;
   perform public.cc_staff_week(code,r.d,jsonb_build_array(payload));
   n:=n+1;
  end loop;
 end loop;
 assert n=6;
 perform public.cc_set_admissions('cb','7','[{"subject":"Mathematics","capacity":1,"mode":"open"}]');
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_admission_action('cb','7','month','Mathematics','reserve')->>'result'='reserved';
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 assert public.cc_plan_readiness('cb','7','Mathematics',other_id)='full';
 assert public.cc_plan_readiness('wb','7','Mathematics',other_id)='available';
 assert public.cc_admission_action('cb','7','month','Mathematics','join')->>'result'='joined';
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.cc_studio_confirm('wb',s,'7','month','Mathematics',null,'BOARDCB1');
  raise exception 'wrong board';exception when sqlstate 'P3201' then null;end;
 perform public.cc_studio_confirm('cb',s,'7','month','Mathematics',null,'BOARDCB1');
 assert (select board from public.cc_studio_payments where member_id=s)='cb';
 assert public.cc_plan_readiness('cb','7','Mathematics',other_id)='full';
 assert public.cc_plan_readiness('ic','7','Mathematics',other_id)='available';
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=2;
 assert (select bool_and(board='cb' and meet='https://meet.google.com/abc-defg-acb') from public.cc_weekly_schedule());
 raise notice 'PASS three independent boards, teacher and room conflicts, hold, queue, approval and private schedule';
end $$;
rollback;
