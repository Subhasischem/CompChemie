-- Only in the disposable membership fixture.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); ordinary uuid:=gen_random_uuid(); t uuid; s uuid; v uuid;
 d date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date+7;
 report jsonb; item jsonb; w public.cc_weekly_sessions%rowtype;
 num_auth int; num_members int; num_payments int;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values
 (a,now(),'{}'),(ordinary,now(),'{"cc_portal":"teacher"}');
 insert into public.cc_traffic_admins values(a);
 perform set_config('request.jwt.claim.sub',ordinary::text,true);
 perform public.cc_teacher_apply_cv('Mathematics','CBSE',array[6],array['Laptop'],
  '919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
 update public.cc_teacher_applications set reviewed_at=now() where user_id=ordinary;
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at)
  values(ordinary,true,'teacher',now()+interval '2 months');
 perform public.cc_set_whatsapp('919000000008',true);
 select count(*) into num_auth from auth.users;
 select count(*) into num_members from public.cc_memberships;
 select count(*) into num_payments from public.cc_studio_payments;
 assert not has_table_privilege('authenticated','public.cc_managed_people','SELECT');
 assert not has_table_privilege('authenticated','public.cc_managed_people','UPDATE');
 assert not has_function_privilege('anon','public.cc_save_managed(uuid,uuid,text,text,int[],text[],boolean)','execute');
 assert not has_function_privilege('anon','public.cc_managed_directory(text,text,boolean,int,text,int)','execute');
 begin perform public.cc_save_managed(null,null,'teacher','Private',array[6],array['Mathematics'],false);
  raise exception 'teacher created account';exception when insufficient_privilege then null;end;
 begin perform public.cc_managed_directory('','',false,null,null,0);
  raise exception 'teacher saw roster';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.cc_save_managed(null,null,'admin','Private',array[6],array['Mathematics'],false);
  raise exception 'escalation';exception when invalid_parameter_value then null;end;
 begin perform public.cc_save_managed(null,null,'student','Two grades',array[6,7],array['Mathematics'],false);
  raise exception 'two grades';exception when invalid_parameter_value then null;end;
 begin perform public.cc_save_managed(null,null,'teacher','Grade 13',array[13],array['Mathematics'],false);
  raise exception 'unknown grade';exception when invalid_parameter_value then null;end;
 begin perform public.cc_save_managed(null,null,'teacher','Private',array[6],array['Unknown'],false);
  raise exception 'unknown subject';exception when invalid_parameter_value then null;end;
 t:=public.cc_save_managed(null,null,'teacher','Tutor',array[6,7],array['Mathematics'],false);
 s:=public.cc_save_managed(null,null,'student','Learner',array[6],array['English','Mathematics'],false);
 assert (select count(*) from auth.users)=num_auth;
 assert (select count(*) from public.cc_memberships)=num_members;
 assert (select count(*) from public.cc_studio_payments)=num_payments;
 assert not exists(select from public.cc_class_whatsapp where user_id in (t,s));
 assert exists(select from public.cc_managed_people where id=t and created_by=a);
 begin perform public.cc_save_managed(null,null,'teacher',' tutor ',array[7,6],array['Mathematics'],false);
  raise exception 'duplicate';exception when unique_violation then null;end;
 report:=public.cc_managed_directory('student','learn',false,6,'Mathematics',0);
 assert (report->>'total')::int=1;
 assert (report->'people'->0->>'id')::uuid=s;
 v:=(report->'people'->0->>'revision')::uuid;
 perform public.cc_save_managed(s,v,'student','Learner',array[6],array['Mathematics'],true);
 begin perform public.cc_save_managed(s,v,'student','Learner',array[6],array['Mathematics'],false);
  raise exception 'stale change';exception when serialization_failure then null;end;
 assert (public.cc_managed_directory('student','',false,6,'Mathematics',0)->>'total')::int=0;
 select revision into v from public.cc_managed_people where id=s;
 perform public.cc_save_managed(s,v,'student','Learner',array[6],array['Mathematics'],false);
 report:=public.cc_batch_week(d);
 assert (report->0->>'managed_count')::int=1 and (report->1->>'managed_count')::int=0;
 assert (report->0->'choices') @> jsonb_build_array(jsonb_build_object('id',t));
 assert not (report->1->'choices') @> jsonb_build_array(jsonb_build_object('id',t));
 item:=jsonb_build_object('grade','6','subject','Mathematics','meet','https://meet.google.com/abc-defg-hij','teacher',ordinary);
 assert public.cc_staff_week(d,jsonb_build_array(item))=1;
 select * into strict w from public.cc_weekly_sessions where week_start=d and grade='6';
 assert (select user_id from public.cc_weekly_recipients(w.id))=ordinary;
 assert public.cc_staff_week(d,jsonb_build_array(item||jsonb_build_object('teacher',t,'substitute',true,'version',w.revision)))=1;
 assert not exists(select from public.cc_weekly_recipients(w.id));
 perform set_config('request.jwt.claim.sub',ordinary::text,true);
 assert not exists(select from public.cc_weekly_schedule());
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert (public.cc_batch_week(d)->0->>'cover')::uuid=t;
 select revision into v from public.cc_managed_people where id=t;
 begin perform public.cc_save_managed(t,v,'teacher','Tutor',array[6,7],array['Mathematics'],true);
  raise exception 'archived assigned tutor';exception when foreign_key_violation then null;end;
 begin perform public.cc_staff_week(d,jsonb_build_array(item||jsonb_build_object(
   'teacher',t,'grade','7','meet','https://meet.google.com/xyz-defg-hij')));
  raise exception 'double booking';exception when exclusion_violation then null;end;
 select revision into v from public.cc_weekly_sessions where id=w.id;
 assert public.cc_staff_week(d,jsonb_build_array(item||jsonb_build_object('teacher',t,'version',v)))=1;
 assert (public.cc_batch_week(d)->0->>'teacher')::uuid=t;
 update public.cc_weekly_sessions set starts=now()-interval '3 hours' where id=w.id returning revision into v;
 perform public.cc_mark_batch(w.id,v,'completed');
 assert (select attendance from public.cc_weekly_sessions where id=w.id)='completed';
 raise notice 'PASS admin-only free enrolment, no Auth or payment, managed weekly students, cover, attendance and conflicts';
end $$;
rollback;
