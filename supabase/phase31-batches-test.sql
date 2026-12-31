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
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at,weekly_plan)
  values(student_id,true,'6',now()+interval '2 months','all');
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
 assert not has_function_privilege('authenticated','public.cc_book_weekly(text,text,timestamptz,integer,text)','execute');
 assert not has_function_privilege('authenticated','public.cc_batch_choices(text,text,timestamptz,integer,uuid)','execute');
 assert not has_function_privilege('anon','public.cc_batch_week(date)','execute');
 begin perform public.cc_batch_week(d);raise exception 'directory exposed';exception when insufficient_privilege then null;end;
 begin perform public.cc_staff_week(d,'[]');raise exception 'non-admin booking';exception when insufficient_privilege then null;end;
 begin perform public.cc_mark_batch(null,null,'absent');raise exception 'non-admin attendance';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 batch:=public.cc_batch_week(d);
 assert jsonb_array_length(batch)=70;
 assert jsonb_array_length(batch->0->'choices')=8;
 assert jsonb_array_length(batch->1->'choices')=7;
 assert jsonb_array_length(batch->10->'choices')=7;
 select jsonb_agg(jsonb_build_object('grade',b.grade,'subject',b.subject,'teacher',teachers[b.grade::int-5],
  'meet','https://meet.google.com/aa'||chr(97+b.grade::int)||'-abcd-aa'||chr(97+((ix-1)%10)::int)) order by b.grade::int,b.starts)
 into batch from public.cc_batch_slots(d) with ordinality b(grade,subject,starts,ix);
 begin
  perform public.cc_staff_week(d,jsonb_build_array(batch->0,jsonb_set(batch->10,'{teacher}',to_jsonb(teachers[1]))));
  raise exception 'accepted double booking';
 exception when exclusion_violation then null;end;
 assert not exists(select from public.cc_weekly_sessions where week_start=d);
 assert public.cc_staff_week(d,batch)=70;
 assert (select count(*) from public.cc_weekly_sessions where week_start=d)=70;
 assert (select count(distinct starts) from public.cc_weekly_sessions where week_start=d)=10;
 assert (public.cc_batch_week(d+7)->0->>'prior_teacher')::uuid=teachers[1];
 select * into strict target from public.cc_weekly_sessions where grade='6' and subject='Mathematics' and week_start=d;
 begin perform public.cc_assign_lesson(teachers[1],student_id,6,'Clash',target.starts+interval '1 hour',45,'');
  raise exception 'private conflict';exception when exclusion_violation then null;end;
 perform public.cc_assign_lesson(sub,student_id,6,'Private',target.starts,30,'');
 item:=(batch->0)||jsonb_build_object('teacher',sub,'version',target.revision,'substitute',true);
 begin perform public.cc_staff_week(d,jsonb_build_array(item));raise exception 'batch conflict';
 exception when exclusion_violation then null;end;
 update public.cc_lessons set cancelled_at=now() where teacher=sub;
 assert public.cc_staff_week(d,jsonb_build_array(item))=1;
 begin perform public.cc_staff_week(d,jsonb_build_array(item));raise exception 'stale edit';
 exception when serialization_failure then null;end;
 assert (select user_id from public.cc_weekly_recipients(target.id))=sub;
 perform set_config('request.jwt.claim.sub',teachers[1]::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=9;
 perform set_config('request.jwt.claim.sub',student_id::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=10;
 perform set_config('request.jwt.claim.sub',sub::text,true);
 assert (select id from public.cc_weekly_schedule())=target.id;
 perform set_config('request.jwt.claim.sub',a::text,true);
 select revision into previous from public.cc_weekly_sessions where id=target.id;
 assert public.cc_staff_week(d,jsonb_build_array((batch->0)||jsonb_build_object('version',previous)))=1;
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
 raise notice 'PASS batch staffing, 70 sessions, substitutes, privacy, conflicts and attendance';
end $$;
rollback;
