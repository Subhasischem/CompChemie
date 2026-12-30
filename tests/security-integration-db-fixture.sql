\set ON_ERROR_STOP on
-- Dedicated disposable database only. Exercise all five phase migrations together.
do $$ begin
 if not exists(select from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated,service_role;
grant execute on function auth.uid() to anon,authenticated,service_role;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
create table public.cc_booster_2027(paper_id text,items jsonb default '[]');
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/secure-access-phase1.sql
\ir ../supabase/private-content-phase1.sql
\ir ../supabase/paid-access.sql
\ir ../supabase/class-access.sql
\ir ../supabase/study-units.sql
\ir ../supabase/study-offers.sql
\ir ../supabase/weekly-classes.sql
\ir ../supabase/annual-membership.sql
\ir ../supabase/teacher-membership.sql
\ir ../supabase/teacher-application.sql
\ir ../supabase/teacher-portals.sql
\ir ../supabase/phase12.sql
\ir ../supabase/phase14.sql
\ir ../supabase/phase16.sql
\ir ../supabase/phase16_2.sql
\ir ../supabase/phase16_3.sql
\ir ../supabase/phase16_5.sql
\ir ../supabase/phase16_6.sql
\ir ../supabase/phase17_1.sql
\ir ../supabase/ai-global-quota.sql
\ir ../supabase/workspace-role.sql
\ir ../supabase/classroom-privacy-phase1.3.sql
\ir ../supabase/security-monitoring-phase1.5.sql
\ir ../supabase/classroom-phase2.5.sql
-- Run the original Phase 1.1 and 1.2 staging assertions with real prerequisites.
\ir ../supabase/ai-global-quota-test.sql
\ir ../supabase/workspace-role-test.sql

-- Exercise interactions not covered by isolated component tests.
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
set local role authenticated;
do $$ begin
 assert public.cc_workspace_role()='teacher';
 assert public.cc_owns_class('20000000-0000-4000-8000-000000000001');
 perform public.cc_record_attendance('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',(now() at time zone 'Asia/Kolkata')::date,'present');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 assert public.cc_workspace_role()='reviewed_student';
 assert exists(select from public.cc_class_attendance where student_id=auth.uid() and status='present');
 assert public.cc_in_class('20000000-0000-4000-8000-000000000001');
 assert not has_function_privilege(current_user,'public.cc_ai_reserve_request(uuid,integer)','execute');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
 assert public.cc_workspace_role()='revision_student';
 assert not exists(select from public.cc_class_attendance);
 assert not public.cc_in_class('20000000-0000-4000-8000-000000000001');
 -- Revision students may collaborate when invited, even though legacy AI is denied.
 assert public.cc_join_class('30000000-0000-4000-8000-000000000001')='20000000-0000-4000-8000-000000000001';
 assert public.cc_in_class('20000000-0000-4000-8000-000000000001');
end $$;
reset role;
set local role service_role;
do $$ begin
 assert public.cc_ai_reserve_request('10000000-0000-4000-8000-000000000002',2)='allowed';
 assert public.cc_ai_reserve_request('10000000-0000-4000-8000-000000000003',2)='allowed';
 assert public.cc_ai_reserve_request('10000000-0000-4000-8000-000000000003',2)='global_limit';
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 assert public.cc_workspace_role()='admin';
 assert (select observed from public.cc_security_review() where signal='ai_requests_reserved')=2;
 perform public.cc_revoke_paid('10000000-0000-4000-8000-000000000003');
 assert exists(select from public.cc_security_audit_report() where event='membership_revoked' and actor_id=auth.uid() and subject_id='10000000-0000-4000-8000-000000000003');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 assert public.cc_workspace_role()='denied';
 assert not public.cc_in_class('20000000-0000-4000-8000-000000000001');
 assert not exists(select id from public.cc_classrooms);
 assert not exists(select from public.cc_class_attendance);
 begin perform public.cc_security_review();raise exception 'unauthorized review';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'PASS: integrated role, classroom privacy, global quota and audit signals' as result;

-- Guard for the separate-session concurrency regression; synthetic CI only.
create table public.cc_security_qa_fixture(marker text primary key);
insert into public.cc_security_qa_fixture values('synthetic-only');
revoke all on public.cc_security_qa_fixture from public,anon,authenticated;
