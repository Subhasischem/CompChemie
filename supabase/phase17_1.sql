begin;
-- Additive hardening; no existing learning records are changed.
create or replace function public.cc_verified_account() returns boolean
language sql stable security definer set search_path='' as $verify$
 select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
$verify$;
revoke all on function public.cc_verified_account() from public,anon,authenticated;
grant execute on function public.cc_verified_account() to authenticated;
create or replace function public.cc_owns_class(cid uuid) returns boolean language sql stable security definer set search_path='' as $verify$
 select public.cc_verified_account() and exists(select 1 from public.cc_classrooms c where c.id=cid and c.teacher_id=auth.uid())
$verify$;
create or replace function public.cc_in_class(cid uuid) returns boolean language sql stable security definer set search_path='' as $verify$
 select public.cc_verified_account() and exists(select 1 from public.cc_class_members m where m.class_id=cid and m.student_id=auth.uid())
$verify$;
-- Restrictive policies apply in addition to existing owner/member policies.
do $policy$
declare tbl text;
begin
 foreach tbl in array array['cc_profiles','cc_learning_backup','cc_teachers','cc_classrooms','cc_class_members','cc_assignments','cc_submissions','cc_grades'] loop
 execute format('drop policy if exists cc_verified_only on public.%I',tbl);
 execute format('create policy cc_verified_only on public.%I as restrictive for all to authenticated using ((select public.cc_verified_account())) with check ((select public.cc_verified_account()))',tbl);
 end loop;
end $policy$;
-- Prevent caller-chosen invitation codes, IDs and creation timestamps.
revoke insert on public.cc_classrooms from authenticated;
grant insert(teacher_id,title) on public.cc_classrooms to authenticated;
revoke all on public.cc_profiles,public.cc_learning_backup,public.cc_teachers,public.cc_classrooms,public.cc_class_members,public.cc_assignments,public.cc_submissions,public.cc_grades from public,anon;
revoke all on public.cc_ai_daily,public.cc_class_exams,public.cc_exam_attempts,public.cc_announcements,public.cc_notification_reads from public,anon,authenticated;
create or replace function public.cc_join_class(code uuid) returns uuid language plpgsql security definer set search_path='' as $verify$
declare cid uuid; owner_id uuid;
begin
 if not public.cc_verified_account() then raise exception 'Verified account required'; end if;
 select id,teacher_id into cid,owner_id from public.cc_classrooms where join_code=code for key share;
 if cid is null or owner_id=auth.uid() then raise exception 'Invalid classroom invitation'; end if;
 insert into public.cc_class_members(class_id,student_id) values(cid,auth.uid()) on conflict do nothing;
 return cid;
end $verify$;
create or replace function public.cc_class_invite(cid uuid) returns uuid language sql stable security definer set search_path='' as $verify$
 select join_code from public.cc_classrooms where id=cid and public.cc_owns_class(cid)
$verify$;
create or replace function public.cc_class_management() returns table(class_id uuid,member_count bigint,assignment_count bigint)
language sql stable security definer set search_path='' as $verify$
 select c.id,(select count(*) from public.cc_class_members m where m.class_id=c.id),(select count(*) from public.cc_assignments a where a.class_id=c.id)
 from public.cc_classrooms c where public.cc_owns_class(c.id)
$verify$;
-- Rotate compromised invitations without changing enrolments.
create or replace function public.cc_rotate_invite(cid uuid) returns uuid language plpgsql security definer set search_path='' as $verify$
declare result uuid;
begin
 if not public.cc_owns_class(cid) then raise exception 'Not authorized'; end if;
 update public.cc_classrooms set join_code=gen_random_uuid() where id=cid and teacher_id=auth.uid() returning join_code into result;
 return result;
end $verify$;
revoke all on function public.cc_rotate_invite(uuid) from public,anon,authenticated;
grant execute on function public.cc_rotate_invite(uuid) to authenticated;
-- Direct owner comparisons in older SECURITY DEFINER functions must also require verified accounts.
create or replace function public.cc_delete_empty_class(cid uuid,confirmation text) returns void
language plpgsql security definer set search_path='' as $verify$
declare c public.cc_classrooms%rowtype;
begin
 if not public.cc_owns_class(cid) then raise exception 'Not authorized'; end if;
 select * into c from public.cc_classrooms where id=cid and teacher_id=auth.uid() for update;
 if c.id is null then raise exception 'Not authorized'; end if;
 if confirmation is distinct from c.title then raise exception 'Type the exact classroom name to confirm'; end if;
 if exists(select 1 from public.cc_class_members m where m.class_id=cid) or exists(select 1 from public.cc_assignments a where a.class_id=cid) or exists(select 1 from public.cc_announcements n where n.class_id=cid) then raise exception 'Only empty classrooms can be deleted'; end if;
 delete from public.cc_classrooms where id=cid and teacher_id=auth.uid();
end $verify$;
-- Avoid leaking draft grades or allowing client-created exam submissions.
drop policy if exists cc_submission_create on public.cc_submissions;
create policy cc_submission_create on public.cc_submissions for insert to authenticated with check(student_id=auth.uid() and public.cc_in_class(class_id) and not public.cc_exam_exists(assignment_id) and exists(select 1 from public.cc_assignments a where a.id=cc_submissions.assignment_id and a.class_id=cc_submissions.class_id and (a.due_at is null or a.due_at>=clock_timestamp())));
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
 case when e.assignment_id is null then 'New written assignment' else 'Timed examination scheduled' end,a.created_at
 from public.cc_assignments a join accessible c on c.id=a.class_id left join public.cc_class_exams e on e.assignment_id=a.id
 where not c.owner
 union all
 select 'deadline:'||a.id::text,c.id,c.title,'deadline',a.title,'Assignment deadline within 48 hours',a.due_at
 from public.cc_assignments a join accessible c on c.id=a.class_id
 where not c.owner and a.due_at between now() and now()+interval '48 hours'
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
create or replace function public.cc_mark_notification_read(key text) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if not public.cc_verified_account() or not exists(select 1 from public.cc_notification_feed() f where f.event_key=key) then raise exception 'Notification not available'; end if;
 insert into public.cc_notification_reads(user_id,event_key) values(auth.uid(),key) on conflict do nothing;
end $fn$;
create or replace function public.cc_mark_all_notifications_read() returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if not public.cc_verified_account() then raise exception 'Verified account required'; end if;
 insert into public.cc_notification_reads(user_id,event_key) select auth.uid(),f.event_key from public.cc_notification_feed() f where not f.is_read on conflict do nothing;
end $fn$;

commit;