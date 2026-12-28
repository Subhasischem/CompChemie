-- Requires teacher-portals.sql. All scheduling decisions are made by membership administrators.
create table public.cc_lessons(
 id uuid primary key default gen_random_uuid(),
 teacher uuid not null references auth.users(id) on delete cascade,
 student uuid not null references auth.users(id) on delete cascade,
 grade integer not null check(grade between 6 and 12),
 topic text not null check(length(btrim(topic)) between 1 and 100),
 starts timestamptz not null,
 minutes integer not null check(minutes between 5 and 240),
 meet text check(meet ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'),
 cancelled_at timestamptz, check(teacher<>student)
);
alter table public.cc_lessons enable row level security;
revoke all on public.cc_lessons from public,anon,authenticated;
create index cc_lessons_teacher on public.cc_lessons(teacher,starts);
create index cc_lessons_student on public.cc_lessons(student,starts);

-- Internal eligibility check. Never expose this directory to members.
create function public.cc_lesson_people(g integer,until_time timestamptz)
returns table(person uuid,kind text,mail text,description text)
language sql stable security definer set search_path='' as $$
 select m.user_id,case when m.paid_track='teacher' then 'teacher' else 'student' end,
 u.email::text,case when m.paid_track='teacher' then a.expertise else nullif(btrim(p.display_name),'') end
 from public.cc_memberships m join auth.users u on u.id=m.user_id
 left join public.cc_teacher_applications a on a.user_id=m.user_id
 left join public.cc_profiles p on p.user_id=m.user_id
 where m.approved and (m.expires_at is null or m.expires_at>=until_time)
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 and ((m.paid_track='teacher' and a.reviewed_at is not null and g=any(a.grades))
 or (m.paid_track=g::text and g between 6 and 12))
$$;
revoke all on function public.cc_lesson_people(integer,timestamptz) from public,anon,authenticated;

create function public.cc_lesson_choices(p_grade integer)
returns table(person uuid,kind text,mail text,description text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select * from public.cc_lesson_people(p_grade,now()) order by 3;
end $$;

create function public.cc_assign_lesson(p_teacher uuid,p_student uuid,p_grade integer,p_topic text,p_starts timestamptz,p_minutes integer,p_meet text)
returns void language plpgsql security definer set search_path='' as $$
declare finish timestamptz:=p_starts+make_interval(mins=>p_minutes);
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_starts<=now() or not isfinite(p_starts) or p_minutes not between 5 and 240 then raise exception 'Choose a future time and a valid duration.';end if;
 -- Serialize competing bookings for either participant in a consistent order.
 perform 1 from public.cc_memberships where user_id in(p_teacher,p_student) order by user_id for update;
 if (select count(*) from public.cc_lesson_people(p_grade,finish)
 where (person=p_teacher and kind='teacher') or (person=p_student and kind='student'))<>2
 then raise exception 'Both memberships must cover this class through the end of the session.';end if;
 if exists(select from public.cc_lessons where cancelled_at is null and
 (teacher=p_teacher or student=p_student) and starts<finish and starts+make_interval(mins=>minutes)>p_starts)
 then raise exception 'Teacher or student already has a session at this time.';end if;
 insert into public.cc_lessons(teacher,student,grade,topic,starts,minutes,meet)
 values(p_teacher,p_student,p_grade,btrim(p_topic),p_starts,p_minutes,nullif(btrim(p_meet),''));
end $$;

create function public.cc_cancel_lesson(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 update public.cc_lessons set cancelled_at=now() where id=p_id and cancelled_at is null and starts+make_interval(mins=>minutes)>now();
 if not found then raise exception 'Session no longer available.';end if;
end $$;

create function public.cc_lesson_schedule()
returns table(id uuid,grade integer,topic text,starts timestamptz,minutes integer,meet text,teacher_label text,student_label text,eligible boolean)
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.cc_membership_admin() is true;
begin
 if auth.uid() is null then raise insufficient_privilege;end if;
 return query
 select l.id,l.grade,l.topic,l.starts,l.minutes,l.meet,
 case when admin then tu.email::text else t.description end,
 case when admin then su.email::text else s.description end,
 t.person is not null and s.person is not null
 from public.cc_lessons l
 join auth.users tu on tu.id=l.teacher join auth.users su on su.id=l.student
 left join lateral public.cc_lesson_people(l.grade,l.starts+make_interval(mins=>l.minutes)) t on t.person=l.teacher and t.kind='teacher'
 left join lateral public.cc_lesson_people(l.grade,l.starts+make_interval(mins=>l.minutes)) s on s.person=l.student and s.kind='student'
 where l.cancelled_at is null and l.starts+make_interval(mins=>l.minutes)>now()
 and (admin or (auth.uid() in(l.teacher,l.student) and t.person is not null and s.person is not null))
 order by l.starts;
end $$;
revoke all on function public.cc_lesson_choices(integer),public.cc_assign_lesson(uuid,uuid,integer,text,timestamptz,integer,text),public.cc_cancel_lesson(uuid),public.cc_lesson_schedule() from public,anon;
grant execute on function public.cc_lesson_choices(integer),public.cc_assign_lesson(uuid,uuid,integer,text,timestamptz,integer,text),public.cc_cancel_lesson(uuid),public.cc_lesson_schedule() to authenticated;
