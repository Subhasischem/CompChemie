-- Classroom-only release. The AI service and workspace roles are unchanged.
begin;
set local lock_timeout='1500ms';
set local statement_timeout='10s';
lock table public.cc_assignments in access exclusive mode;
lock table public.cc_teachers,public.cc_classrooms,public.cc_class_members,public.cc_grades,public.cc_submissions in share row exclusive mode;
do $preflight$
begin
  if to_regclass('public.cc_class_attendance') is not null or to_regprocedure('public.cc_record_attendance(uuid,uuid,date,text)') is not null or to_regprocedure('public.cc_classroom_active()') is not null or to_regprocedure('public.cc_classroom_teacher()') is not null or exists(select from pg_attribute where attrelid='public.cc_assignments'::regclass and attname='opens_at' and not attisdropped) or exists(select from pg_constraint where conrelid='public.cc_assignments'::regclass and conname='cc_assignment_open_before_due') or exists(select from pg_policies where schemaname='public' and policyname in ('cc_active_classroom_only','cc_assignment_release','cc_submission_release','cc_attendance_read')) then raise exception 'Unexpected classroom schema change'; end if;
  if exists(select from public.cc_teachers t left join public.cc_memberships m using(user_id) left join public.cc_traffic_admins a using(user_id) where a.user_id is null and (m.approved and (m.expires_at is null or m.expires_at>now()) and m.paid_track='teacher') is not true) then raise exception 'Review teacher entitlement changes'; end if;
end $preflight$;
create temporary table cc28_existing on commit drop as select id,to_jsonb(a) as before_row from public.cc_assignments a;
-- Phase 1.3: enforce classroom membership at the database boundary.
-- Apply after phase17_1.sql and teacher-membership.sql. No rows are changed.

create or replace function public.cc_classroom_active() returns boolean
language sql stable security definer set search_path='' as $fn$
 select public.cc_verified_account() and coalesce(public.cc_membership_status() in ('admin','active'),false)
$fn$;

-- An active teacher subscription alone is not classroom owner authorization.
-- The administrator-provisioned classroom teacher roster is still required.
create or replace function public.cc_classroom_teacher() returns boolean
language sql stable security definer set search_path='' as $fn$
 select public.cc_classroom_active()
   and (public.cc_membership_admin() or coalesce(public.cc_paid_track()='teacher',false))
   and exists(select 1 from public.cc_teachers t where t.user_id=auth.uid())
$fn$;
revoke all on function public.cc_classroom_active(),public.cc_classroom_teacher() from public,anon,authenticated;
grant execute on function public.cc_classroom_active(),public.cc_classroom_teacher() to authenticated;

-- Existing SECURITY DEFINER RPCs delegate to these helpers, including grading,
-- exam start/save/finish, invitations, class management and announcements.
create or replace function public.cc_owns_class(cid uuid) returns boolean
language sql stable security definer set search_path='' as $fn$
 select public.cc_classroom_teacher() and exists(
   select 1 from public.cc_classrooms c where c.id=cid and c.teacher_id=auth.uid())
$fn$;
create or replace function public.cc_in_class(cid uuid) returns boolean
language sql stable security definer set search_path='' as $fn$
 select public.cc_classroom_active() and exists(
   select 1 from public.cc_class_members m where m.class_id=cid and m.student_id=auth.uid())
$fn$;
revoke all on function public.cc_owns_class(uuid),public.cc_in_class(uuid) from public,anon,authenticated;
grant execute on function public.cc_owns_class(uuid),public.cc_in_class(uuid) to authenticated;

-- Intersect with existing per-row policies, including direct REST reads of a
-- student's own roster entry, submissions and published grades.
do $policy$
declare tbl text;
begin
 foreach tbl in array array['cc_teachers','cc_classrooms','cc_class_members','cc_assignments','cc_submissions','cc_grades'] loop
   execute format('drop policy if exists cc_active_classroom_only on public.%I',tbl);
   execute format('create policy cc_active_classroom_only on public.%I as restrictive for all to authenticated using ((select public.cc_classroom_active())) with check ((select public.cc_classroom_active()))',tbl);
 end loop;
end $policy$;

-- The old classroom owner branch checked teacher_id only. A downgraded teacher
-- must not retain that access or create new classrooms using a stale roster row.
drop policy if exists cc_class_read on public.cc_classrooms;
create policy cc_class_read on public.cc_classrooms for select to authenticated
using(public.cc_owns_class(id) or public.cc_in_class(id));
drop policy if exists cc_class_create on public.cc_classrooms;
create policy cc_class_create on public.cc_classrooms for insert to authenticated
with check(teacher_id=auth.uid() and (select public.cc_classroom_teacher()));
drop policy if exists cc_teacher_self on public.cc_teachers;
create policy cc_teacher_self on public.cc_teachers for select to authenticated
using(user_id=auth.uid() and (select public.cc_classroom_teacher()));

-- Joining and notification writes previously checked verification alone.
create or replace function public.cc_join_class(code uuid) returns uuid
language plpgsql security definer set search_path='' as $fn$
declare cid uuid; owner_id uuid;
begin
 if not public.cc_classroom_active() then raise exception 'Active classroom membership required' using errcode='42501'; end if;
 select id,teacher_id into cid,owner_id from public.cc_classrooms where join_code=code for key share;
 if cid is null or owner_id=auth.uid() then raise exception 'Invalid classroom invitation'; end if;
 insert into public.cc_class_members(class_id,student_id) values(cid,auth.uid()) on conflict do nothing;
 return cid;
end $fn$;
create or replace function public.cc_mark_notification_read(key text) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if not public.cc_classroom_active() or not exists(select 1 from public.cc_notification_feed() f where f.event_key=key) then
   raise exception 'Notification not available' using errcode='42501';
 end if;
 insert into public.cc_notification_reads(user_id,event_key) values(auth.uid(),key) on conflict do nothing;
end $fn$;
create or replace function public.cc_mark_all_notifications_read() returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if not public.cc_classroom_active() then raise exception 'Active classroom membership required' using errcode='42501'; end if;
 insert into public.cc_notification_reads(user_id,event_key)
 select auth.uid(),f.event_key from public.cc_notification_feed() f where not f.is_read on conflict do nothing;
end $fn$;
revoke all on function public.cc_join_class(uuid),public.cc_mark_notification_read(text),public.cc_mark_all_notifications_read() from public,anon,authenticated;
grant execute on function public.cc_join_class(uuid),public.cc_mark_notification_read(text),public.cc_mark_all_notifications_read() to authenticated;

-- Profiles and personal backups retain their existing verified self-only policies.
-- No classroom, enrolment, grade, answer or other student record is deleted.

-- Apply after phase17_1.sql, never on production as part of CI.
-- NULL means immediately available, including every historical assignment.
alter table public.cc_assignments add column if not exists opens_at timestamptz;
alter table public.cc_assignments drop constraint if exists cc_assignment_open_before_due;
alter table public.cc_assignments add constraint cc_assignment_open_before_due
 check(opens_at is null or due_at is null or opens_at < due_at);
grant insert(opens_at) on public.cc_assignments to authenticated;
-- Restrictive policy composes with owner/member and verified-account policies.
drop policy if exists cc_assignment_release on public.cc_assignments;
create policy cc_assignment_release on public.cc_assignments as restrictive for select to authenticated
 using(public.cc_owns_class(class_id) or opens_at is null or opens_at<=now());
-- Existing submission guards still enforce enrollment, identity, deadline and no direct exam submissions.
-- This explicit restrictive check additionally blocks writes to unreleased assignments.
drop policy if exists cc_submission_release on public.cc_submissions;
create policy cc_submission_release on public.cc_submissions as restrictive for insert to authenticated
 with check(exists(select 1 from public.cc_assignments a where a.id=cc_submissions.assignment_id
 and a.class_id=cc_submissions.class_id and (a.opens_at is null or a.opens_at<=clock_timestamp())));

-- No attendance data for nonmembers; no public roster or presence tracking.
create table if not exists public.cc_class_attendance(
 class_id uuid not null,
 student_id uuid not null,
 attendance_date date not null,
 status text not null check(status in ('present','absent','excused')),
 primary key(class_id,student_id,attendance_date),
 foreign key(class_id,student_id) references public.cc_class_members(class_id,student_id) on delete cascade
);
alter table public.cc_class_attendance enable row level security;
revoke all on public.cc_class_attendance from public,anon,authenticated;
grant select on public.cc_class_attendance to authenticated;
drop policy if exists cc_attendance_read on public.cc_class_attendance;
create policy cc_attendance_read on public.cc_class_attendance for select to authenticated using(
 public.cc_verified_account() and (public.cc_owns_class(class_id) or (student_id=auth.uid() and public.cc_in_class(class_id)))
);
create or replace function public.cc_record_attendance(cid uuid,sid uuid,day date,mark text) returns void
language plpgsql security definer set search_path='' as $attendance$
begin
 if not public.cc_owns_class(cid) then raise exception 'Not authorized' using errcode='42501'; end if;
 if day is null or day > (now() at time zone 'Asia/Kolkata')::date or mark is null or mark not in ('present','absent','excused','not recorded') then
  raise exception 'Invalid attendance record' using errcode='22023';
 end if;
 perform 1 from public.cc_class_members m where m.class_id=cid and m.student_id=sid for key share;
 if not found then raise exception 'Student not enrolled' using errcode='42501'; end if;
 if mark='not recorded' then
  delete from public.cc_class_attendance a where a.class_id=cid and a.student_id=sid and a.attendance_date=day;
 else
  insert into public.cc_class_attendance(class_id,student_id,attendance_date,status) values(cid,sid,day,mark)
  on conflict(class_id,student_id,attendance_date) do update set status=excluded.status;
 end if;
end $attendance$;
revoke all on function public.cc_record_attendance(uuid,uuid,date,text) from public,anon,authenticated;
grant execute on function public.cc_record_attendance(uuid,uuid,date,text) to authenticated;

-- Notification feed is SECURITY DEFINER, so it must explicitly enforce release.
create or replace function public.cc_notification_feed() returns table(
 event_key text,class_id uuid,class_title text,kind text,title text,body text,event_at timestamptz,is_read boolean
) language sql stable security definer set search_path='' as $fn$
 with accessible as (
 select c.id,c.title,(c.teacher_id=auth.uid()) as owner
 from public.cc_classrooms c
 where public.cc_owns_class(c.id) or public.cc_in_class(c.id)
 ), events as (
 select 'announcement:'||n.id::text as k,c.id as cid,c.title as ct,'announcement'::text as ty,n.title as ttl,n.body as msg,n.created_at as ts
 from public.cc_announcements n join accessible c on c.id=n.class_id
 union all
 select 'assignment:'||a.id::text,c.id,c.title,case when e.assignment_id is null then 'assignment' else 'exam' end,a.title,
 case when e.assignment_id is null then 'New written assignment' else 'Timed examination scheduled' end,coalesce(a.opens_at,a.created_at)
 from public.cc_assignments a join accessible c on c.id=a.class_id left join public.cc_class_exams e on e.assignment_id=a.id
 where not c.owner and (a.opens_at is null or a.opens_at<=now())
 union all
 select 'deadline:'||a.id::text,c.id,c.title,'deadline',a.title,'Assignment deadline within 48 hours',a.due_at
 from public.cc_assignments a join accessible c on c.id=a.class_id
 where not c.owner and (a.opens_at is null or a.opens_at<=now()) and a.due_at between now() and now()+interval '48 hours'
 and not exists(select 1 from public.cc_class_exams e where e.assignment_id=a.id)
 and not exists(select 1 from public.cc_submissions s where s.assignment_id=a.id and s.student_id=auth.uid())
 union all
 select 'exam-open:'||a.id::text,c.id,c.title,'exam reminder',a.title,'Examination opens within 48 hours',e.opens_at
 from public.cc_assignments a join accessible c on c.id=a.class_id join public.cc_class_exams e on e.assignment_id=a.id
 where not c.owner and e.opens_at>now() and e.opens_at<=now()+interval '48 hours'
 union all
 select 'exam-close:'||a.id::text,c.id,c.title,'exam reminder',a.title,'Examination closes within 48 hours',e.closes_at
 from public.cc_assignments a join accessible c on c.id=a.class_id join public.cc_class_exams e on e.assignment_id=a.id
 where not c.owner and e.opens_at<=now() and e.closes_at>now() and e.closes_at<=now()+interval '48 hours'
 and not exists(select 1 from public.cc_submissions s where s.assignment_id=a.id and s.student_id=auth.uid())
 union all
 select 'result:'||a.id::text||':'||extract(epoch from g.updated_at)::text,c.id,c.title,'result',a.title,'Your assessment result has been published or updated',g.updated_at
 from public.cc_grades g join public.cc_assignments a on a.id=g.assignment_id join accessible c on c.id=a.class_id
 where g.student_id=auth.uid() and g.published
 ), recent as (
 select * from events order by ts desc,k limit 200
 )
 select e.k,e.cid,e.ct,e.ty,e.ttl,e.msg,e.ts,(r.event_key is not null)
 from recent e left join public.cc_notification_reads r on r.user_id=auth.uid() and r.event_key=e.k
 order by e.ts desc,e.k
$fn$;

revoke all on function public.cc_record_attendance(uuid,uuid,date,text),public.cc_classroom_teacher(),public.cc_classroom_active() from service_role;
revoke all on table public.cc_class_attendance from service_role;
do $cc_check$
begin
 if exists(select 1 from pg_temp.cc28_existing b full join public.cc_assignments a using(id) where a.id is null or b.id is null or a.opens_at is not null or b.before_row is distinct from (to_jsonb(a)-'opens_at')) then raise exception 'Assignment changed during rollout'; end if;
 if (select count(*) from pg_policies where schemaname='public' and policyname='cc_active_classroom_only' and permissive='RESTRICTIVE')<>6 or (select count(*) from pg_policies where schemaname='public' and policyname in ('cc_assignment_release','cc_submission_release') and permissive='RESTRICTIVE')<>2 then raise exception 'Missing classroom policy';end if;
 if not (select relrowsecurity from pg_class where oid='public.cc_class_attendance'::regclass) or has_table_privilege('anon','public.cc_class_attendance','select') or has_table_privilege('authenticated','public.cc_class_attendance','insert,update,delete,truncate') or not has_table_privilege('authenticated','public.cc_class_attendance','select') or not has_column_privilege('authenticated','public.cc_assignments','opens_at','insert') or has_function_privilege('anon','public.cc_record_attendance(uuid,uuid,date,text)','execute') or not has_function_privilege('authenticated','public.cc_record_attendance(uuid,uuid,date,text)','execute') then raise exception 'Unexpected attendance privileges';end if;
 if public.cc_classroom_active() is not false or public.cc_classroom_teacher() is not false or exists(select from public.cc_notification_feed()) then raise exception 'No-session access';end if;
end $cc_check$;
set local role authenticated;
do $denied$
begin
 if exists(select id from public.cc_classrooms) or exists(select id from public.cc_assignments) or exists(select from public.cc_class_attendance) then raise exception 'Missing identity can read records';end if;
 begin
  perform public.cc_record_attendance(null,null,current_date,'present');
  raise exception 'Attendance with no identity unexpectedly accepted';
 exception when insufficient_privilege then null;end;
end $denied$;
reset role;
notify pgrst, 'reload schema';
commit;
