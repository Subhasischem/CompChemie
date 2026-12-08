begin;
create table if not exists public.cc_announcements(
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.cc_classrooms(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 100),
 body text not null check(char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists cc_announcements_class_time on public.cc_announcements(class_id,created_at desc);
create table if not exists public.cc_notification_reads(
 user_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null check(char_length(event_key)<=180),
 read_at timestamptz not null default now(),
 primary key(user_id,event_key)
);
alter table public.cc_announcements enable row level security;
alter table public.cc_notification_reads enable row level security;
revoke all on public.cc_announcements,public.cc_notification_reads from public,anon,authenticated;
-- All access is through authenticated, permission-checked RPCs.
create or replace function public.cc_publish_announcement(cid uuid,heading text,message text) returns uuid
language plpgsql security definer set search_path='' as $fn$
declare result uuid;
begin
 if auth.uid() is null or not public.cc_owns_class(cid) then raise exception 'Not authorized'; end if;
 insert into public.cc_announcements(class_id,title,body) values(cid,btrim(heading),btrim(message)) returning id into result;
 return result;
end $fn$;
-- Deletion of a classroom containing an announcement must not silently erase it.
create or replace function public.cc_announcement_class_guard() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
 if exists(select 1 from public.cc_announcements n where n.class_id=old.id)
 and exists(select 1 from public.cc_teachers t where t.user_id=old.teacher_id)
 then raise exception 'Classroom contains announcements and cannot be deleted as empty'; end if;
 return old;
end $fn$;
drop trigger if exists cc_announcement_class_guard on public.cc_classrooms;
create trigger cc_announcement_class_guard before delete on public.cc_classrooms for each row execute function public.cc_announcement_class_guard();
revoke all on function public.cc_announcement_class_guard() from public,anon,authenticated;
-- Compute the feed on demand. No background scheduler or provider required.
create or replace function public.cc_notification_feed() returns table(
 event_key text,class_id uuid,class_title text,kind text,title text,body text,event_at timestamptz,is_read boolean
) language sql stable security definer set search_path='' as $fn$
 with accessible as (
 select c.id,c.title,(c.teacher_id=auth.uid()) as owner
 from public.cc_classrooms c
 where c.teacher_id=auth.uid() or public.cc_in_class(c.id)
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
 if auth.uid() is null or not exists(select 1 from public.cc_notification_feed() f where f.event_key=key) then raise exception 'Notification not available'; end if;
 insert into public.cc_notification_reads(user_id,event_key) values(auth.uid(),key) on conflict do nothing;
end $fn$;
create or replace function public.cc_mark_all_notifications_read() returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 insert into public.cc_notification_reads(user_id,event_key) select auth.uid(),f.event_key from public.cc_notification_feed() f where not f.is_read on conflict do nothing;
end $fn$;
revoke all on function public.cc_publish_announcement(uuid,text,text),public.cc_notification_feed(),public.cc_mark_notification_read(text),public.cc_mark_all_notifications_read() from public,anon,authenticated;
grant execute on function public.cc_publish_announcement(uuid,text,text),public.cc_notification_feed(),public.cc_mark_notification_read(text),public.cc_mark_all_notifications_read() to authenticated;
commit;