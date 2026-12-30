begin;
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

commit;
