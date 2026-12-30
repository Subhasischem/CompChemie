\set ON_ERROR_STOP on
-- Persistent synthetic snapshot seed for CI-only backup rehearsal.
begin;
insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001',now(),'{}'),
 ('10000000-0000-4000-8000-000000000002',now(),'{"cc_portal":"teacher"}'),
 ('10000000-0000-4000-8000-000000000003',now(),'{"cc_portal":"student"}'),
 ('10000000-0000-4000-8000-000000000004',now(),'{"cc_portal":"student"}');
insert into public.cc_traffic_admins values('10000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select public.cc_teacher_apply_cv('Chemistry','CBSE',array[10],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
update public.cc_teacher_applications set reviewed_at=now() where user_id='10000000-0000-4000-8000-000000000002';
insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values
 ('10000000-0000-4000-8000-000000000002',true,'teacher',now()+interval '1 day'),
 ('10000000-0000-4000-8000-000000000003',true,'10',now()+interval '1 day'),
 ('10000000-0000-4000-8000-000000000004',true,'11',now()+interval '1 day');
insert into public.cc_teachers values('10000000-0000-4000-8000-000000000002');
insert into public.cc_classrooms(id,teacher_id,title,join_code) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','Integrated classroom','30000000-0000-4000-8000-000000000001');
insert into public.cc_class_members(class_id,student_id) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
insert into public.cc_reviewed_courses(track) values('10');
insert into storage.objects(bucket_id,name) values('cc-protected-content','worksheet-engine.html'),('cc-protected-content','classes/10/worksheet-engine.html');
set local role service_role;
do $$ begin
 assert public.cc_ai_reserve_request('10000000-0000-4000-8000-000000000002',2)='allowed';
 assert public.cc_ai_reserve_request('10000000-0000-4000-8000-000000000003',2)='allowed';
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.cc_revoke_paid('10000000-0000-4000-8000-000000000003');
reset role;
commit;
