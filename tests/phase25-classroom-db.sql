\set ON_ERROR_STOP on
-- Disposable isolated PostgreSQL only; no production credentials.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
-- Those three legacy unrelated tables are referenced by phase17_1 only.
create table public.cc_profiles(id uuid);
create table public.cc_learning_backup(id uuid);
create table public.cc_ai_daily(id uuid);
\ir ../supabase/phase16.sql
\ir ../supabase/phase16_2.sql
\ir ../supabase/phase16_3.sql
\ir ../supabase/phase16_5.sql
\ir ../supabase/phase16_6.sql
\ir ../supabase/phase17_1.sql
\ir ../supabase/classroom-phase2.5.sql
\ir ../supabase/classroom-phase2.5.sql
begin;
insert into auth.users values
('10000000-0000-4000-8000-000000000001',now(),null),
('10000000-0000-4000-8000-000000000002',now(),null),
('10000000-0000-4000-8000-000000000003',now(),null),
('10000000-0000-4000-8000-000000000004',now(),null);
insert into public.cc_teachers values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000004');
insert into public.cc_classrooms(id,teacher_id,title) values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Synthetic class');
insert into public.cc_class_members(class_id,student_id) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'),
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
insert into public.cc_assignments(id,class_id,title,instructions,opens_at,due_at,max_marks) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Future private','Future prompt',now()+interval '1 hour',now()+interval '2 hours',10),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Released','Released prompt',null,now()+interval '2 hours',10);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$begin
 assert (select count(*) from public.cc_assignments)=2;
 perform public.cc_record_attendance('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',(now() at time zone 'Asia/Kolkata')::date,'present');
 perform public.cc_record_attendance('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',(now() at time zone 'Asia/Kolkata')::date,'absent');
 assert (select count(*) from public.cc_class_attendance)=2;
 assert not has_table_privilege(current_user,'public.cc_class_attendance','INSERT');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 assert (select count(*) from public.cc_assignments)=1;
 assert not exists(select 1 from public.cc_notification_feed() where title='Future private');
 assert (select count(*) from public.cc_class_attendance)=1;
 assert (select status from public.cc_class_attendance)='present';
 begin
  perform public.cc_record_attendance('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',current_date,'absent');
  raise exception 'Student attendance write allowed';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.cc_submissions(assignment_id,class_id,student_id,answer) values('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',auth.uid(),'early');
  raise exception 'Early submission allowed';
 exception when insufficient_privilege then null; end;
 insert into public.cc_submissions(assignment_id,class_id,student_id,answer) values('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',auth.uid(),'valid');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 perform public.cc_save_grade('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',8,'Private draft',false);
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 assert (select count(*) from public.cc_grades)=0;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 perform public.cc_save_grade('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',8,'Published feedback',true);
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 assert (select feedback from public.cc_grades)='Published feedback';
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 assert (select count(*) from public.cc_grades)=0;
 assert (select status from public.cc_class_attendance)='absent';
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
 assert (select count(*) from public.cc_class_attendance)=0;
 assert (select count(*) from public.cc_assignments)=0;
 begin
  perform public.cc_record_attendance('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',current_date,'present');
  raise exception 'Cross-class attendance write allowed';
 exception when insufficient_privilege then null; end;
end$$;
reset role;
update public.cc_assignments set opens_at=now()-interval '1 hour' where title='Future private';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$begin
 assert (select count(*) from public.cc_assignments)=2;
 assert exists(select 1 from public.cc_notification_feed() where title='Future private');
 assert not has_function_privilege('anon','public.cc_record_attendance(uuid,uuid,date,text)','EXECUTE');
end$$;
rollback;
