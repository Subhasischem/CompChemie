-- Synthetic accounts and lessons for the isolated membership fixture only.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); q uuid:=gen_random_uuid(); t uuid:=gen_random_uuid();
 d date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date+7;
 ts timestamptz; sess uuid; priv uuid; stamp timestamptz; rev uuid; nextrev uuid; info jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 (a,'a@example.invalid',now(),'{}'),(s,'s@example.invalid',now(),'{"cc_portal":"student"}'),
 (q,'q@example.invalid',now(),'{"cc_portal":"student"}'),(t,'t@example.invalid',now(),'{"cc_portal":"teacher"}');
 insert into public.cc_traffic_admins values(a);
 assert not has_table_privilege('authenticated','public.cc_student_register','select');
 assert not has_table_privilege('authenticated','public.cc_time_off','insert');
 assert not has_table_privilege('authenticated','public.cc_ops_classes','select');
 assert not has_function_privilege('anon','public.cc_register(uuid)','execute');
 assert not has_function_privilege('authenticated','public.cc_sync_register(uuid,uuid)','execute');
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform public.cc_teacher_apply_cv('Physics, Chemistry, Biology, Mathematics','CBSE',array[11,12],array['Laptop'],
 '919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
 update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values(t,true,'teacher',now()+interval '2 months');
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at,weekly_plan,board)
 values(s,true,'11',now()+interval '2 months','all','cb');
 select starts into ts from public.cc_program_slots('cb',d) where grade='11' and subject='Physics' order by starts limit 1;
 assert jsonb_array_length(public.cc_availability(d)->'slots')=20;
 assert exists(select from public.cc_batch_choices('cb','11','Physics',ts,60,null) where id=t);
 perform public.cc_set_availability(t,ts,true);
 assert not exists(select from public.cc_batch_choices('cb','11','Physics',ts,60,null) where id=t);
 perform set_config('request.jwt.claim.sub',q::text,true);
 begin perform public.cc_set_availability(t,ts,false);raise exception 'student edited teacher';exception when insufficient_privilege then null;end;
 begin perform public.cc_availability(d,t);raise exception 'student saw teacher';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.cc_set_availability(t,ts,false);
 begin perform public.cc_assign_lesson(t,s,11,'Clash',ts,30,'');raise exception 'student clash';exception when exclusion_violation then null;end;
 perform public.cc_staff_week('cb',d,jsonb_build_array(jsonb_build_object('grade','11','subject','Physics','starts',ts,'teacher',t,'meet','https://meet.google.com/abc-defg-hij')));
 select id into strict sess from public.cc_weekly_sessions where board='cb' and starts=ts;
 begin perform public.cc_set_availability(t,ts,true);raise exception 'blocked busy teacher';exception when exclusion_violation then null;end;
 perform public.cc_assign_lesson(t,s,11,'Private',(d::timestamp+interval '10 hours') at time zone 'Asia/Kolkata',30,'');
 select id into strict priv from public.cc_lessons where student=s;
 assert exists(select from public.cc_student_register where slot=priv and person=s);
 perform public.cc_cancel_lesson(priv);
 insert into public.cc_studio_payments(member_id,verified_by,reference_digest,track,plan,board,amount,renewal)
 values(s,a,sha256(convert_to('TESTREF123','UTF8')),'11','all','cb',999,false);
 assert public.cc_exam_readiness('neet-cb','11',s)='conflict';
 insert into public.cc_exam_places(person,cohort,grade,expires_at) values(q,'jee-wb','12',now()+interval '1 month');
 assert public.cc_plan_readiness('cb','11',null,q)='conflict';
 perform set_config('request.jwt.claim.sub',s::text,true);
 info:=public.cc_my_operations();
 assert info->'receipts'->0->>'amount'='999' and info::text not like '%digest%';
 assert info->'events'->0->>'cancelled_at' is not null;
 begin perform public.cc_class_checkin(sess);raise exception 'early check-in';exception when insufficient_privilege then null;end;
 update public.cc_weekly_sessions set starts=now()-interval '5 minutes' where id=sess;
 stamp:=public.cc_class_checkin(sess);
 assert public.cc_class_checkin(sess)=stamp and stamp is not null;
 assert public.cc_my_operations()::text not like '%meet.google%';
 perform set_config('request.jwt.claim.sub',q::text,true);
 assert jsonb_array_length(public.cc_my_operations()->'receipts')=0;
 assert jsonb_array_length(public.cc_my_operations()->'events')=0;
 begin perform public.cc_register(sess);raise exception 'register leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_class_checkin(sess);raise exception 'unassigned check-in';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 info:=public.cc_register(sess);
 assert jsonb_array_length(info)=1 and info::text not like '%@example%';
 assert (info->0->>'checkin')::timestamptz=stamp and info->0->>'verdict' is null;
 assert public.cc_register_dates(((now()-interval '5 minutes') at time zone 'Asia/Kolkata')::date)->0->>'checked'='1';
 rev:=(info->0->>'revision')::uuid;
 begin perform public.cc_mark_student(sess,s,rev,'absent');raise exception 'early absence';exception when insufficient_privilege then null;end;
 nextrev:=public.cc_mark_student(sess,s,rev,'present');
 begin perform public.cc_mark_student(sess,s,rev,'excused');raise exception 'stale change';exception when serialization_failure then null;end;
 update public.cc_weekly_sessions set starts=now()-interval '2 hours' where id=sess;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.cc_mark_student(sess,s,nextrev,'absent');
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_my_operations()::text like '%"absent"%';
 begin perform public.cc_class_checkin(sess);raise exception 'late check-in';exception when insufficient_privilege then null;end;
end $$;
rollback;
