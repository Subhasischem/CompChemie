-- Phase 1.3: enforce classroom membership at the database boundary.
-- Apply after phase17_1.sql and teacher-membership.sql. No rows are changed.
begin;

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
commit;
