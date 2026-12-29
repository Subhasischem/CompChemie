\set ON_ERROR_STOP on
-- Run in the disposable membership_qa database, after membership-db-fixture.sql.
-- This uses the real membership and classroom migrations, not mocked policies.
do $$ begin
 if not exists(select from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
\ir ../supabase/phase12.sql
\ir ../supabase/phase14.sql
\ir ../supabase/phase16.sql
\ir ../supabase/phase16_2.sql
\ir ../supabase/phase16_3.sql
\ir ../supabase/phase16_5.sql
\ir ../supabase/phase16_6.sql
\ir ../supabase/phase17_1.sql
\ir ../supabase/classroom-privacy-phase1.3.sql
\ir ../supabase/classroom-privacy-phase1.3.sql
begin;
-- Deterministic synthetic accounts: teachers 1 & 2, students 3 & 4,
-- outsider 5, admin 6, pending 7, unverified 8, unassigned 9.
insert into auth.users(id,email,email_confirmed_at)
select ('10000000-0000-4000-8000-00000000000'||n)::uuid,
 'classroom-qa-'||n||'@example.invalid',case when n=8 then null else now() end
from generate_series(1,9) n;
insert into public.cc_memberships(user_id,approved,paid_track,expires_at)
select ('10000000-0000-4000-8000-00000000000'||n)::uuid,true,
 case when n in (1,2) then 'teacher' when n=9 then null else '10' end,
 now()+interval '2 days' from unnest(array[1,2,3,4,5,8,9]) n;
insert into public.cc_traffic_admins values('10000000-0000-4000-8000-000000000006');
insert into public.cc_teachers values('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
insert into public.cc_classrooms(id,teacher_id,title,join_code) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA class A','30000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','QA class B','30000000-0000-4000-8000-000000000002');
insert into public.cc_class_members(class_id,student_id) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004');
insert into public.cc_assignments(id,class_id,title,instructions,max_marks) values
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','QA assignment','Synthetic exercise',10);
insert into public.cc_submissions(assignment_id,class_id,student_id,answer)
select '40000000-0000-4000-8000-000000000001',class_id,student_id,'Synthetic answer'
from public.cc_class_members where class_id='20000000-0000-4000-8000-000000000001';
insert into public.cc_grades(assignment_id,student_id,marks,published) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',8,true),
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004',7,false);
insert into public.cc_profiles(user_id,display_name) values
 ('10000000-0000-4000-8000-000000000003','QA student A'),('10000000-0000-4000-8000-000000000004','QA student B');
insert into public.cc_learning_backup(user_id,payload) values
 ('10000000-0000-4000-8000-000000000003','{"qa":1}'),('10000000-0000-4000-8000-000000000004','{"qa":2}');

set local role anon;
do $$ begin
 assert not has_function_privilege(current_user,'public.cc_classroom_active()','execute');
 assert not has_function_privilege(current_user,'public.cc_join_class(uuid)','execute');
 assert not has_function_privilege(current_user,'public.cc_exam_start(uuid)','execute');
 assert not has_table_privilege(current_user,'public.cc_submissions','select');
end $$;
reset role;
set local role authenticated;
do $qa$
declare
 t uuid:='10000000-0000-4000-8000-000000000001';
 t2 uuid:='10000000-0000-4000-8000-000000000002';
 s uuid:='10000000-0000-4000-8000-000000000003';
 peer uuid:='10000000-0000-4000-8000-000000000004';
 outsider uuid:='10000000-0000-4000-8000-000000000005';
 admin_id uuid:='10000000-0000-4000-8000-000000000006';
 a uuid:='20000000-0000-4000-8000-000000000001';
 b uuid:='20000000-0000-4000-8000-000000000002';
 invite uuid:='30000000-0000-4000-8000-000000000001';
 assignment uuid:='40000000-0000-4000-8000-000000000001';
 exam uuid; result jsonb; blocked uuid;
begin
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert public.cc_classroom_teacher() and public.cc_owns_class(a) and not public.cc_owns_class(b);
 assert (select count(*) from public.cc_class_members)=2;
 assert (select count(*) from public.cc_submissions)=2;
 assert (select count(*) from public.cc_grades)=2;
 assert public.cc_class_invite(a)=invite and public.cc_class_invite(b) is null;
 assert (select count(*) from public.cc_class_management())=1;
 insert into public.cc_classrooms(teacher_id,title) values(t,'QA owner may create');
 perform public.cc_save_grade(assignment,peer,6,'Synthetic draft',false);
 perform public.cc_publish_announcement(a,'QA','Synthetic announcement');
 exam:=public.cc_create_exam(a,'QA exam','QA',now()-interval '1 minute',now()+interval '1 hour',20,1,0,
 '[{"prompt":"Synthetic question","options":["A","B","C","D"],"correct":0}]');
 perform set_config('cc.qa.exam',exam::text,true);
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_in_class(a) and not public.cc_owns_class(a) and not public.cc_classroom_teacher();
 assert (select count(*) from public.cc_class_members)=1;
 assert (select student_id from public.cc_submissions)=s;
 assert (select student_id from public.cc_grades)=s;
 assert (select display_name from public.cc_profiles)='QA student A';
 assert (select payload from public.cc_learning_backup)='{"qa":1}'::jsonb;
 update public.cc_profiles set display_name='forbidden' where user_id=peer;
 assert not found;
 assert public.cc_class_invite(a) is null;
 assert not has_column_privilege(current_user,'public.cc_classrooms','join_code','select');
 assert not has_table_privilege(current_user,'public.cc_class_exams','select');
 assert not has_table_privilege(current_user,'public.cc_exam_attempts','select');
 assert not has_table_privilege(current_user,'public.cc_grades','update');
 assert exists(select from public.cc_notification_feed() where class_id=a);
 result:=public.cc_exam_start(exam);
 assert result->'questions'->0->>'prompt'='Synthetic question';
 assert not ((result->'questions'->0) ? 'correct');
 perform public.cc_exam_save(exam,0,0);
 begin perform public.cc_save_grade(assignment,peer,9,'Unauthorized',true); raise exception 'unexpected grade access';
 exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
 begin insert into public.cc_classrooms(teacher_id,title) values(s,'Unauthorized');
 raise exception 'unexpected classroom creation'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',peer::text,true);
 assert (select student_id from public.cc_submissions)=peer;
 assert not exists(select from public.cc_grades);
 assert (select payload from public.cc_learning_backup)='{"qa":2}'::jsonb;
 assert (select started_at from public.cc_exam_list(a) where assignment_id=exam) is null;
 begin perform public.cc_exam_save(exam,0,1); raise exception 'unexpected attempt update';
 exception when raise_exception then if sqlerrm<>'Attempt closed' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',t2::text,true);
 assert not public.cc_owns_class(a) and public.cc_owns_class(b);
 assert not exists(select from public.cc_submissions);
 assert not exists(select from public.cc_grades);
 assert not exists(select from public.cc_notification_feed() where class_id=a);
 begin perform public.cc_rotate_invite(a); raise exception 'unexpected invite rotation';
 exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 assert not exists(select id from public.cc_classrooms);
 assert not exists(select from public.cc_exam_list(a));
 assert not exists(select from public.cc_notification_feed());
 begin perform public.cc_exam_start(exam); raise exception 'unexpected exam access';
 exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
 assert public.cc_join_class(invite)=a;
 assert public.cc_in_class(a);
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert public.cc_classroom_active() and not public.cc_classroom_teacher() and not public.cc_owns_class(a);
 assert not exists(select from public.cc_submissions);
 for blocked in select ('10000000-0000-4000-8000-00000000000'||n)::uuid from unnest(array[7,8,9]) n loop
   perform set_config('request.jwt.claim.sub',blocked::text,true);
   assert not public.cc_classroom_active();
   begin perform public.cc_join_class(invite); raise exception 'unexpected join'; exception when insufficient_privilege then null; end;
 end loop;
end $qa$;
reset role;

-- A previously enrolled account loses access without deleting historical data.
update public.cc_memberships set approved=false where user_id='10000000-0000-4000-8000-000000000003';
update public.cc_memberships set expires_at=now()-interval '1 second' where user_id='10000000-0000-4000-8000-000000000004';
update auth.users set banned_until=now()+interval '1 day' where id='10000000-0000-4000-8000-000000000005';
-- Simulate an active account with a stale classroom teacher roster grant.
update public.cc_memberships set paid_track='10' where user_id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
do $qa$
declare a uuid:='20000000-0000-4000-8000-000000000001'; exam uuid:=current_setting('cc.qa.exam')::uuid; blocked uuid;
begin
 for blocked in select ('10000000-0000-4000-8000-00000000000'||n)::uuid from unnest(array[3,4,5]) n loop
   perform set_config('request.jwt.claim.sub',blocked::text,true);
   assert not public.cc_classroom_active() and not public.cc_in_class(a);
   assert not exists(select id from public.cc_classrooms);
   assert not exists(select from public.cc_class_members);
   assert not exists(select from public.cc_assignments);
   assert not exists(select from public.cc_submissions);
   assert not exists(select from public.cc_grades);
   assert not exists(select from public.cc_exam_list(a));
   assert not exists(select from public.cc_notification_feed());
   begin perform public.cc_mark_all_notifications_read(); raise exception 'unexpected notification write'; exception when insufficient_privilege then null; end;
   begin perform public.cc_exam_finish(exam); raise exception 'unexpected exam finish';
   exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
 end loop;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 assert (select payload from public.cc_learning_backup)='{"qa":1}'::jsonb;
 begin perform public.cc_exam_save(exam,0,1); raise exception 'unexpected revoked exam save';
 exception when raise_exception then if sqlerrm<>'Attempt closed' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 assert public.cc_classroom_active() and not public.cc_classroom_teacher();
 assert not public.cc_owns_class(a) and not exists(select id from public.cc_classrooms);
 assert not exists(select from public.cc_teachers);
 assert not exists(select from public.cc_submissions);
 assert not exists(select from public.cc_class_management());
 begin perform public.cc_publish_announcement(a,'Unauthorized','Unauthorized'); raise exception 'unexpected announcement';
 exception when raise_exception then if sqlerrm<>'Not authorized' then raise; end if; end;
end $qa$;
reset role;
-- Revocation is an access change, not deletion. Restoring eligibility restores access.
do $$ begin
 assert (select count(*) from public.cc_submissions where class_id='20000000-0000-4000-8000-000000000001')=2;
 assert (select count(*) from public.cc_exam_attempts where assignment_id=current_setting('cc.qa.exam')::uuid)=1;
end $$;
update public.cc_memberships set approved=true where user_id='10000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 assert public.cc_in_class('20000000-0000-4000-8000-000000000001');
 assert (select count(*) from public.cc_grades)=1;
 assert (public.cc_exam_finish(current_setting('cc.qa.exam')::uuid)->>'submitted')::boolean;
end $$;
reset role;
rollback;
select 'PASS: classroom membership, data isolation and RPC authorization' as result;
