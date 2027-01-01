\set ON_ERROR_STOP on
-- Separate disposable database; roles are shared with the earlier fixtures.
create schema auth;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
insert into auth.users(id,email,email_confirmed_at) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin@example.invalid',now()),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','student@example.invalid',now()),('cccccccc-cccc-4ccc-8ccc-cccccccccccc','unverified@example.invalid',null);
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/secure-access-phase1.sql
begin;
insert into public.cc_traffic_admins values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
set local role anon;
do $fn$ begin if has_function_privilege(current_user,'public.cc_membership_status()','EXECUTE') then raise exception 'anonymous membership access';end if;end $fn$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin
if public.cc_membership_status()<>'pending' then raise exception 'pending status';end if;
if has_table_privilege(current_user,'public.cc_memberships','INSERT') then raise exception 'self approval';end if;
begin perform public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,30);raise exception 'unexpected approval';exception when insufficient_privilege then null;end;
end $fn$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $fn$ begin if public.cc_membership_status()<>'admin' then raise exception 'admin denied';end if;perform public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,30);end $fn$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin if public.cc_membership_status()<>'active' then raise exception 'active denied';end if;end $fn$;
reset role;
update public.cc_memberships set expires_at=now()-interval '1 day' where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local role authenticated;
do $fn$ begin if public.cc_membership_status()<>'expired' then raise exception 'expiry failed';end if;end $fn$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false,null);
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin if public.cc_membership_status()<>'revoked' then raise exception 'revocation failed';end if;end $fn$;
select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
do $fn$ begin if public.cc_membership_status()<>'unverified' then raise exception 'unverified accepted';end if;end $fn$;
reset role;
rollback;

-- Simulate broad pre-existing read policies to prove the extra restriction applies.
create schema storage;
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select on storage.objects to authenticated;
create policy legacy on storage.objects for select to authenticated using(true);
create table public.cc_booster_2027(paper_id text,items jsonb default '[]');
grant select on public.cc_booster_2027 to authenticated;
create policy legacy on public.cc_booster_2027 for select to authenticated using(true);
insert into storage.objects select 'cc-protected-content',p from unnest(array['worksheet-engine.html','classes/10/worksheet-engine.html','classes/11/worksheet-engine.html','tracks/ic10/worksheet-engine.html']) p;
insert into public.cc_booster_2027(paper_id) values ('cb10-1'),('cb10-2'),('wb10-2'),('ic10-3'),('cb12-2');
insert into public.cc_traffic_admins values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.cc_memberships(user_id,approved,expires_at) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,now()+interval '3 days');
\ir ../supabase/paid-access.sql
\ir ../supabase/class-access.sql
\ir ../supabase/study-units.sql
insert into public.cc_study_units select g,1,'Mock','Note','Example','[1,2,3,4,5]'::jsonb from generate_series(6,12) g;
begin;
insert into public.cc_reviewed_courses(track) values ('10'),('12');
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 assert public.cc_open_courses()=array['10'];
 assert public.cc_membership_status()='unassigned';
 assert not exists(select from public.cc_study_units);
 assert not has_table_privilege('anon','public.cc_study_units','select');
 assert not has_table_privilege('authenticated','public.cc_study_units','insert');
 assert not exists(select from storage.objects);
 begin perform public.cc_confirm_payment(auth.uid(),'10',false);raise exception 'self assignment';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select public.cc_confirm_payment('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10',true);
do $$ begin
 assert (select count(*) from storage.objects)=4;
 assert (select count(*) from public.cc_study_units)=7;
 assert (select expires_at from public.cc_paid_list(0) where paid_track='10') between now()+interval '2 days' and now()+interval '4 days';
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 assert public.cc_paid_track()='10';
 assert (select grade from public.cc_study_units)=10;
 assert (select count(*) from public.cc_booster_2027)=4;
 assert not exists(select from public.cc_booster_2027 where paper_id like '%12-%');
 assert (select name from storage.objects)='classes/10/worksheet-engine.html';
end $$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
reset role;
insert into storage.objects values ('cc-protected-content','classes/12/worksheet-engine.html');
set local role authenticated;
select public.cc_confirm_payment('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','12',false);
do $$ begin
 assert (select expires_at from public.cc_paid_list(0) where paid_track='12')>now()+interval '28 days';
end $$;
select public.cc_revoke_paid('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 assert public.cc_paid_track() is null;
 assert not exists(select from public.cc_study_units);
 assert not exists(select from public.cc_booster_2027);
 assert not exists(select from storage.objects);
end $$;
rollback;

\ir ../supabase/study-offers.sql
\ir ../supabase/weekly-classes.sql
\ir ../supabase/annual-membership.sql
\ir ../supabase/teacher-membership.sql
\ir ../supabase/teacher-application.sql
begin;
insert into public.cc_traffic_admins select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' where not exists(select from public.cc_traffic_admins);
insert into public.cc_study_offers(grade) values (7),(8),(10);
delete from public.cc_study_units where grade in (7,10);
insert into public.cc_study_units
 select g,u,'Study','Notes','Example','[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb
 from unnest(array[7,10]) g cross join generate_series(1,5) u;
set local role anon;
do $check$ begin
 assert public.cc_study_classes()=array['7'];
 assert not has_table_privilege('anon','public.cc_study_offers','insert');
end $check$;
reset role;
delete from public.cc_booster_2027;
insert into public.cc_booster_2027
 select b||'10-'||n,(select jsonb_agg(jsonb_build_array('Question','Answer')) from generate_series(1,10))
 from unnest(array['wb','ic','cb']) b cross join generate_series(1,6) n;
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $check$ begin
 assert public.cc_study_classes()=array['7','10'];
 assert public.cc_open_courses()='{}'::text[];
end $check$;
select public.cc_confirm_payment('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10',false);
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $check$ begin
 assert public.cc_paid_track()='10';
 assert (select count(*) from public.cc_study_units)=5;
 assert (select count(*) from public.cc_booster_2027)=18;
 assert not exists(select from storage.objects);
 assert not has_table_privilege('authenticated','public.cc_study_offers','insert');
end $check$;
do $check$ begin
 assert not has_table_privilege('authenticated','public.cc_class_whatsapp','select');
 assert not has_function_privilege('anon','public.cc_my_whatsapp()','execute');
 begin perform public.cc_class_recipients('10'); raise exception 'student saw roster'; exception when insufficient_privilege then null; end;
 begin perform public.cc_set_whatsapp('919000000001',false); raise exception 'missing consent'; exception when insufficient_privilege then null; end;
 perform public.cc_set_whatsapp('919000000001',true);
 assert public.cc_my_whatsapp()='919000000001';
 perform set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
 begin perform public.cc_set_whatsapp('919000000002',true); raise exception 'unverified'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 assert public.cc_my_whatsapp() is null;
 assert (select count(*) from public.cc_class_recipients('10'))=1;
 assert not exists(select from public.cc_class_recipients('7'));
end $check$;
reset role;
update public.cc_memberships set expires_at=now()-interval '1 day' where paid_track='10';
set local role authenticated;
do $check$ begin
 assert not exists(select from public.cc_class_recipients('10'));
 perform set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
 perform public.cc_set_whatsapp(null,false);
 assert public.cc_my_whatsapp() is null;
end $check$;
do $check$ begin
 assert not has_function_privilege('anon','public.cc_confirm_annual(uuid,text)','execute');
 begin perform public.cc_confirm_annual(auth.uid(),'10');raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 begin perform public.cc_confirm_annual('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','8');raise exception 'unavailable class approved';
 exception when others then if sqlerrm<>'Class unavailable' then raise;end if;end;
 perform public.cc_confirm_annual('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10');
end $check$;
reset role;
do $check$ begin
 assert exists(select from public.cc_memberships where paid_track='10' and approved and expires_at=((now() at time zone 'Asia/Kolkata')+interval '1 year') at time zone 'Asia/Kolkata');
end $check$;
update public.cc_memberships set expires_at='2032-02-29 11:30:00+05:30' where paid_track='10';
set local role authenticated;
select public.cc_confirm_annual('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','10');
reset role;
do $check$ begin
 assert exists(select from public.cc_memberships where paid_track='10' and expires_at='2033-02-28 11:30:00+05:30');
end $check$;
set local role authenticated;
do $check$ declare student uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; begin
 assert not has_function_privilege('anon','public.cc_confirm_teacher(uuid,boolean)','execute');
 begin perform public.cc_confirm_teacher(student,false);raise exception 'confirmation skipped';exception when insufficient_privilege then null;end;
 perform public.cc_revoke_paid(student);
 begin perform public.cc_confirm_teacher(student,true);raise exception 'missing form';exception when others then if sqlerrm<>'Reviewed application required' then raise;end if;end;
 assert not has_table_privilege('authenticated','public.cc_teacher_applications','select');
 assert not has_function_privilege('anon','public.cc_teacher_application(uuid)','execute');
end $check$;
reset role;
update public.cc_memberships set approved=true,expires_at=now()-interval '1 day' where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local role authenticated;
do $check$ declare student uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; admin_id uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; begin
 perform set_config('request.jwt.claim.sub',student::text,true);
 begin perform public.cc_teacher_apply('Chemistry','CBSE',array[7],array[]::text[],'919000000001','919000000002',true);raise exception 'missing devices';exception when check_violation then null;end;
 begin perform public.cc_teacher_application(admin_id);raise exception 'read another account';exception when insufficient_privilege then null;end;
 perform public.cc_teacher_apply('Chemistry','CBSE, ICSE',array[7,10],array['Tablet','Laptop'],'919000000001','919000000002',true);
 assert public.cc_teacher_application(student)->>'boards'='CBSE, ICSE';
 begin perform public.cc_review_teacher(student,now());raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert (select count(*) from public.cc_teacher_applicants(array[student]))=1;
 begin perform public.cc_confirm_teacher(student,true);raise exception 'unreviewed';exception when others then if sqlerrm<>'Reviewed application required' then raise;end if;end;
 perform public.cc_review_teacher(student,(public.cc_teacher_application(student)->>'submitted_at')::timestamptz);
 perform public.cc_confirm_teacher(student,true);
 perform set_config('request.jwt.claim.sub',student::text,true);
 assert public.cc_paid_track()='teacher';
 assert not public.cc_membership_admin();
 assert (select count(distinct grade) from public.cc_study_units)>=2;
 assert (select count(*) from public.cc_booster_2027)=18;
 assert (select name from storage.objects)='worksheet-engine.html';
 begin perform public.cc_confirm_teacher(student,true);raise exception 'self approval';exception when insufficient_privilege then null;end;
 begin perform public.cc_class_recipients('10');raise exception 'roster exposed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 perform public.cc_confirm_teacher(student,true);
end $check$;
reset role;
do $check$ begin
 assert exists(select from public.cc_memberships where paid_track='teacher' and expires_at>now()+interval '729 days');
end $check$;
update public.cc_memberships set expires_at=now()-interval '1 second' where paid_track='teacher';
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $check$ begin
 assert public.cc_paid_track() is null;
 assert not exists(select from storage.objects);
 assert not exists(select from public.cc_study_units);
 assert not exists(select from public.cc_booster_2027);
end $check$;
rollback;

-- Check private lessons using synthetic teacher and student accounts.
alter table auth.users add column raw_user_meta_data jsonb;
\ir ../supabase/phase12.sql
\ir ../supabase/teacher-portals.sql
\ir ../supabase/private-lessons.sql
\ir ../supabase/private-lessons-test.sql

\ir ../supabase/weekly-subjects.sql
\ir ../supabase/mathematics.sql
\ir ../supabase/weekly-subjects-test.sql

\ir ../supabase/admin-studio.sql
\ir ../supabase/admin-studio-test.sql

\ir ../supabase/weekday-batches.sql
\ir ../supabase/weekday-batches-test.sql

\ir ../supabase/phase31-batches.sql
\ir ../supabase/phase31-batches-test.sql

\ir ../supabase/managed-enrolment.sql
-- Run the original authenticated teacher suite again after the planner change.
\ir ../supabase/phase31-batches-test.sql
\ir ../supabase/managed-enrolment-test.sql

\ir ../supabase/admissions.sql
\ir ../supabase/admissions-test.sql

\ir ../supabase/batch-limit.sql
\ir ../supabase/batch-limit-test.sql

\ir ../supabase/twice-weekly.sql
\ir ../supabase/twice-weekly-test.sql

\ir ../supabase/boards.sql
\ir ../supabase/boards-test.sql

\ir ../supabase/entrance.sql
\ir ../supabase/entrance-test.sql

\ir ../supabase/academic-operations.sql
\ir ../supabase/academic-operations-test.sql

\ir ../supabase/shared-exams.sql
\ir ../supabase/shared-exams-test.sql

\ir ../supabase/monthly-pricing.sql
\ir ../supabase/monthly-pricing-test.sql
