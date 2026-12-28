-- Transactional test with synthetic accounts. Run after lesson-records.sql.
begin;
do $$
declare a uuid:=gen_random_uuid();t uuid:=gen_random_uuid();s uuid:=gen_random_uuid();other_id uuid:=gen_random_uuid();slot timestamptz:=now()+interval '1 day';lid uuid;
begin
insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(t,now(),'{"cc_portal":"teacher"}'),(s,now(),'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}'),(a,now(),'{}');
insert into public.cc_traffic_admins(user_id) values(a);
perform set_config('request.jwt.claim.sub',t::text,true);
perform public.cc_teacher_apply_cv('Math','CBSE',array[10],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values(t,true,'teacher',slot+interval '2 days'),(s,true,'10',slot+interval '2 days'),(other_id,true,'10',slot+interval '2 days');
perform set_config('request.jwt.claim.sub',a::text,true);
perform public.cc_assign_lesson(t,s,10,'Synthetic',slot,60,'');
select id into strict lid from public.cc_lessons where teacher=t;
begin perform public.cc_record_class(lid,'completed',null);raise exception 'future';exception when raise_exception then if sqlerrm not like 'Class has%' then raise;end if;end;
update public.cc_lessons set starts=now()-interval '2 hours',cancelled_at=now() where id=lid;
if exists(select from public.cc_class_history() where id=lid) then raise exception 'cancelled';end if;
update public.cc_lessons set cancelled_at=null where id=lid;
perform public.cc_record_class(lid,'absent',null);
perform set_config('request.jwt.claim.sub',s::text,true);
begin perform public.cc_student_feedback(lid,4,'test');raise exception 'absent';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub',a::text,true);
perform public.cc_record_class(lid,'completed',(select recorded_at from public.cc_class_history() where id=lid));
perform set_config('request.jwt.claim.sub',s::text,true);
perform public.cc_student_feedback(lid,4,'test');
perform public.cc_student_feedback(lid,5,'revised');
if not exists(select from public.cc_class_history() where id=lid and rating=5 and teacher_email is null and can_rate) then raise exception 'student history';end if;
perform set_config('request.jwt.claim.sub',other_id::text,true);
begin perform public.cc_student_feedback(lid,1,'test');raise exception 'other';exception when insufficient_privilege then null;end;
if exists(select from public.cc_class_history() where id=lid) then raise exception 'leak';end if;
perform set_config('request.jwt.claim.sub',t::text,true);
begin perform public.cc_record_class(lid,'absent',null);raise exception 'teacher';exception when insufficient_privilege then null;end;
if not exists(select from public.cc_class_history() where id=lid and rating is null and comment_text is null and outcome='completed' and not can_rate) then raise exception 'private';end if;
perform set_config('request.jwt.claim.sub',a::text,true);
if not exists(select from public.cc_class_history() where id=lid and rating=5 and comment_text='revised') then raise exception 'review';end if;
end $$;
select 'passed' as tests;
rollback;
