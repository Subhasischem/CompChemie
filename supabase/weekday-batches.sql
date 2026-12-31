-- Apply after mathematics.sql. Existing sessions, expiry dates and payments
-- remain unchanged. Only new weekly bookings use the weekday timetable.
begin;
create or replace function public.cc_book_weekly(p_class text,p_subject text,p_starts timestamptz,p_minutes integer,p_meet text)
returns uuid language plpgsql security definer set search_path='' as $$
declare slot uuid; local_start timestamp:=p_starts at time zone 'Asia/Kolkata';
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_starts is null or not isfinite(p_starts) or p_starts<=now()
  or not exists(select from public.cc_subject_catalog() where grade=p_class and subject=p_subject)
 then raise exception 'Choose a listed class, subject and future time';end if;
 if p_minutes is distinct from 120 or not exists(
  select from (values
   (1,'Mathematics','English'), (2,'Physics','Bengali'), (3,'Chemistry','Hindi'),
   (4,'Biology','History'), (5,'Geography','Computer')
  ) as slots(day_number,early,late)
  where slots.day_number=extract(isodow from local_start)
  and ((local_start::time=time '17:00' and slots.early=p_subject)
    or (local_start::time=time '19:00' and slots.late=p_subject))
 ) then raise exception 'Choose the two-hour IST slot for this subject' using errcode='23514';end if;
 if p_meet is null or p_meet !~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 then raise exception 'Invalid Google Meet link' using errcode='22023';end if;

 -- Keep the original grade lock and serialize room checks across grades.
 perform pg_advisory_xact_lock(21067,p_class::integer);
 perform pg_advisory_xact_lock(21068,hashtext(p_meet));
 -- Even an earlier invitation can contain a still-usable Meet URL.
 if exists(select from public.cc_weekly_sessions w
  where w.meet=p_meet and (w.grade<>p_class or w.subject<>p_subject))
 then raise exception 'Use a separate Meet room for each grade and subject' using errcode='22023';end if;
 if exists(select from public.cc_weekly_sessions w where w.grade=p_class and w.cancelled_at is null
  and w.starts<p_starts+interval '120 minutes' and p_starts<w.starts+make_interval(mins=>w.minutes))
 then raise exception 'Another subject is already scheduled at this time' using errcode='23P01';end if;
 insert into public.cc_weekly_sessions(grade,subject,starts,minutes,meet)
 values(p_class,p_subject,p_starts,p_minutes,p_meet) returning id into slot;
 return slot;
end $$;
revoke all on function public.cc_book_weekly(text,text,timestamptz,integer,text) from public,anon;
grant execute on function public.cc_book_weekly(text,text,timestamptz,integer,text) to authenticated;
commit;
