-- After private-lessons.sql. Attendance is recorded manually after the scheduled end.
create table public.cc_lesson_records (
 lesson_id uuid primary key references public.cc_lessons(id) on delete cascade,
 outcome text not null check(outcome in ('completed','incomplete','absent')),
 recorded_at timestamptz not null default now(),
 recorded_by uuid references auth.users(id) on delete set null,
 rating integer check(rating between 1 and 5),
 comment_text text check(length(comment_text)<=500),
 feedback_at timestamptz
);
alter table public.cc_lesson_records enable row level security;
revoke all on public.cc_lesson_records from public,anon,authenticated;

create function public.cc_record_class(p_id uuid,p_outcome text,p_previous timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare previous_stamp timestamptz;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 perform 1 from public.cc_lessons where id=p_id and cancelled_at is null
 and starts+make_interval(mins=>minutes)<=now() for update;
 if not found then raise exception 'Class has not ended or was cancelled';end if;
 select recorded_at into previous_stamp from public.cc_lesson_records where lesson_id=p_id for update;
 if previous_stamp is distinct from p_previous then raise exception 'Refresh records before editing';end if;
 insert into public.cc_lesson_records(lesson_id,outcome,recorded_by,recorded_at)
 values(p_id,p_outcome,auth.uid(),clock_timestamp())
 on conflict(lesson_id) do update set outcome=excluded.outcome,recorded_at=excluded.recorded_at,recorded_by=excluded.recorded_by;
end $$;

create function public.cc_student_feedback(p_id uuid,p_rating integer,p_comment text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.cc_membership_status() is distinct from 'active'
 or p_rating is null or p_rating not between 1 and 5 or length(p_comment)>500 then raise insufficient_privilege;end if;
 update public.cc_lesson_records r set rating=p_rating,comment_text=nullif(btrim(p_comment),''),feedback_at=clock_timestamp()
 from public.cc_lessons l where l.id=p_id and r.lesson_id=l.id and r.outcome='completed'
 and l.student=auth.uid() and l.cancelled_at is null and l.starts+make_interval(mins=>l.minutes)<=now()
 and public.cc_paid_track()=l.grade::text;
 if not found then raise insufficient_privilege;end if;
end $$;

-- No meeting links or private contact details in participant history.
create function public.cc_class_history()
returns table(id uuid,grade integer,topic text,starts timestamptz,minutes integer,teacher_email text,student_email text,
 outcome text,recorded_at timestamptz,rating integer,comment_text text,can_rate boolean)
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.cc_membership_admin() is true;uid uuid:=auth.uid();track text:=public.cc_paid_track();
begin
 if uid is null or (not admin and public.cc_membership_status() is distinct from 'active') then raise insufficient_privilege;end if;
 return query select l.id,l.grade,l.topic,l.starts,l.minutes,
 case when admin then t.email::text end,case when admin then s.email::text end,
 coalesce(r.outcome,'pending'),r.recorded_at,
 case when (admin or uid=l.student) and r.outcome='completed' then r.rating end,
 case when (admin or uid=l.student) and r.outcome='completed' then r.comment_text end,
 coalesce(uid=l.student and r.outcome='completed' and not admin,false)
 from public.cc_lessons l join auth.users t on t.id=l.teacher join auth.users s on s.id=l.student
 left join public.cc_lesson_records r on r.lesson_id=l.id
 where l.cancelled_at is null and l.starts+make_interval(mins=>l.minutes)<=now()
 and (admin or (uid=l.teacher and track='teacher') or (uid=l.student and track=l.grade::text))
 order by l.starts desc,l.id;
end $$;
revoke all on function public.cc_record_class(uuid,text,timestamptz),public.cc_student_feedback(uuid,integer,text),public.cc_class_history() from public,anon;
grant execute on function public.cc_record_class(uuid,text,timestamptz),public.cc_student_feedback(uuid,integer,text),public.cc_class_history() to authenticated;
