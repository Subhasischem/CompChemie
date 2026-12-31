\set ON_ERROR_STOP on
-- psql reports the actual connection target in these built-in variables.
select :'HOST' = '127.0.0.1' and :'PORT' = '54322' as local_target \gset
\if :local_target
\else
  select 1/0 as refused_nonlocal_target;
\endif
-- For the local Supabase CLI default DB port only; never use hosted staging.
-- Run only after creating exactly the six synthetic users and uploading the
-- two synthetic files to the private bucket. No delete/update of real users.
begin;
do $$
declare
 names text[] := array['teacher','member','outsider','revision','denied','admin'];
 teacher uuid; member_id uuid; admin_id uuid;
begin
 if inet_server_addr() is null or
    not (inet_server_addr() <<= inet '127.0.0.0/8' or inet_server_addr() <<= inet '172.16.0.0/12')
    or current_database() <> 'postgres' then
   raise exception 'Use an isolated local CLI database';
 end if;
 if (select count(*) from auth.users) <> 6
   or (select count(*) from auth.users where email_confirmed_at is not null
       and email = any(array(select 'cc-phase17-' || n || '@example.invalid' from unnest(names) n))) <> 6
   or exists(select from public.cc_memberships)
   or exists(select from public.cc_traffic_admins)
   or exists(select from public.cc_classrooms)
   or exists(select from public.cc_reviewed_courses)
   then
   raise exception 'Refusing nonempty or non-synthetic staging database';
 end if;
 if not exists(select from storage.buckets where id='cc-protected-content' and public is false)
   or (select count(*) from storage.objects where bucket_id='cc-protected-content') <> 2
   or (select count(*) from storage.objects where bucket_id='cc-protected-content'
     and name in ('worksheet-engine.html','classes/10/worksheet-engine.html')) <> 2 then
   raise exception 'Upload exactly the two synthetic private storage objects first';
 end if;
 select id into strict teacher from auth.users where email='cc-phase17-teacher@example.invalid';
 select id into strict member_id from auth.users where email='cc-phase17-member@example.invalid';
 select id into strict admin_id from auth.users where email='cc-phase17-admin@example.invalid';
 insert into public.cc_traffic_admins values(admin_id);
 insert into public.cc_teacher_accounts values(teacher) on conflict do nothing;
 insert into public.cc_teacher_applications(user_id,expertise,boards,grades,devices,calling,whatsapp,reviewed_at)
 values(teacher,'Chemistry','Synthetic test',array[10],array['Laptop'],'12025550101','12025550101',now());
 insert into public.cc_teacher_cvs values(teacher,convert_to('%PDF-1.4 synthetic %%EOF','UTF8'));
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at)
 select id,true,case email when 'cc-phase17-teacher@example.invalid' then 'teacher'
     when 'cc-phase17-revision@example.invalid' then '11' else '10' end,now()+interval '1 day'
 from auth.users where email in ('cc-phase17-teacher@example.invalid','cc-phase17-member@example.invalid',
     'cc-phase17-outsider@example.invalid','cc-phase17-revision@example.invalid');
 insert into public.cc_teachers values(teacher);
 insert into public.cc_reviewed_courses(track) values('10');
 if public.cc_open_courses() is distinct from array['10']::text[] then
   raise exception 'Synthetic private inventory not ready';
 end if;
 insert into public.cc_classrooms(id,teacher_id,title,join_code)
 values('74000000-0000-4000-8000-000000000001',teacher,'Synthetic phase 1.7 classroom',
 '74000000-0000-4000-8000-000000000002');
 insert into public.cc_class_members(class_id,student_id)
 values('74000000-0000-4000-8000-000000000001',member_id);
end $$;
commit;
insert into public.cc_assignments(class_id,title,instructions,max_marks) values ('74000000-0000-4000-8000-000000000001','Earlier','Synthetic prior assignment',10);
create temporary table test_saved_functions as select oid, pg_get_functiondef(oid) as definition from pg_proc where pronamespace='public'::regnamespace and proname in ('cc_owns_class','cc_in_class','cc_notification_feed','cc_join_class','cc_mark_notification_read','cc_mark_all_notifications_read');
create temporary table test_saved_policies as select to_jsonb(p) as definition from pg_policies p where schemaname='public';
