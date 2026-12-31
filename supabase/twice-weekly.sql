-- Apply after batch-limit.sql. Never reshape a published class in place.
begin;
lock table public.cc_weekly_sessions in share row exclusive mode;
do $$
begin
 if exists(select from public.cc_weekly_sessions where cancelled_at is null
   and starts+make_interval(mins=>minutes)>now()) then
  raise exception 'Review active and future bookings before switching the timetable';
 end if;
end $$;
-- The exact start now identifies the session. Preserve cancelled rows and history.
create unique index cc_weekly_grade_start on public.cc_weekly_sessions(grade,starts) where cancelled_at is null;
drop index public.cc_one_weekly_session;
create index cc_weekly_batch_lookup on public.cc_weekly_sessions(grade,subject,week_start,starts);

create or replace function public.cc_batch_slots(d date)
returns table(grade text,subject text,starts timestamptz)
language sql immutable set search_path='' as $$
 select g::text,s,((d+((i-1)/4)::int)::timestamp+
   make_interval(hours=>17+((i-1)%4)::int)) at time zone 'Asia/Kolkata'
 from generate_series(6,12) g cross join unnest(array[
  'Mathematics','Biology','English','History',
  'Physics','Geography','Bengali','Computer',
  'Chemistry','Mathematics','Hindi','English',
  'Biology','Physics','History','Bengali',
  'Geography','Chemistry','Computer','Hindi']::text[]) with ordinality subjects(s,i)
$$;

create or replace function public.cc_book_weekly(p_class text,p_subject text,p_starts timestamptz,p_minutes integer,p_meet text)
returns uuid language plpgsql security definer set search_path='' as $$
declare slot uuid; local_start timestamp:=p_starts at time zone 'Asia/Kolkata';
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_starts is null or not isfinite(p_starts) or p_starts<=now()
  or not exists(select from public.cc_subject_catalog() where grade=p_class and subject=p_subject)
 then raise exception 'Choose a listed class, subject and future time';end if;
 if p_minutes is distinct from 60 or not exists(
  select from public.cc_batch_slots(date_trunc('week',local_start)::date) b
  where b.grade=p_class and b.subject=p_subject and b.starts=p_starts
 ) then raise exception 'Choose the one-hour IST slot for this subject' using errcode='23514';end if;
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
  and w.starts<p_starts+interval '60 minutes' and p_starts<w.starts+make_interval(mins=>w.minutes))
 then raise exception 'Another subject is already scheduled at this time' using errcode='23P01';end if;
 insert into public.cc_weekly_sessions(grade,subject,starts,minutes,meet)
 values(p_class,p_subject,p_starts,p_minutes,p_meet) returning id into slot;
 return slot;
end $$;

create or replace function public.cc_batch_week(p_monday date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 then raise exception 'Select a Monday';end if;
 return (select jsonb_agg(jsonb_build_object(
  'grade',b.grade,'subject',b.subject,'starts',coalesce(w.starts,b.starts),'minutes',coalesce(w.minutes,60),
  'id',w.id,'version',w.revision,'teacher',coalesce(w.managed_lead,w.lead_teacher),'cover',coalesce(w.managed_cover,w.cover_teacher),
  'lead_label',coalesce(u.email,ml.label||' · Managed · '||left(ml.id::text,6)),
  'cover_label',coalesce(v.email,mc.label||' · Managed · '||left(mc.id::text,6)),
  'managed_count',(select count(*) from public.cc_managed_people m where not m.archived
    and m.kind='student' and b.grade::int=any(m.grades) and b.subject=any(m.subjects)),'attendance',w.attendance,'meet',w.meet,
  'prior_teacher',prev.lead_teacher,'prior_meet',prev.meet,
  'cancelled',w.id is null and exists(select from public.cc_weekly_sessions x
    where x.grade=b.grade and x.subject=b.subject and x.starts=b.starts and x.cancelled_at is not null),
  'choices',coalesce((select jsonb_agg(to_jsonb(c) order by c.label,c.id)
   from public.cc_batch_choices(b.grade,b.subject,coalesce(w.starts,b.starts),coalesce(w.minutes,60),w.id) c),'[]'::jsonb)
 ) order by b.grade::int,b.starts)
 from public.cc_batch_slots(p_monday) b
 left join public.cc_weekly_sessions w on w.starts=b.starts and w.grade=b.grade
  and w.subject=b.subject and w.cancelled_at is null
 left join auth.users u on u.id=w.lead_teacher left join auth.users v on v.id=w.cover_teacher
 left join public.cc_managed_people ml on ml.id=w.managed_lead
 left join public.cc_managed_people mc on mc.id=w.managed_cover
 left join lateral (select coalesce(x.managed_lead,x.lead_teacher) as lead_teacher,x.meet from public.cc_weekly_sessions x
   where x.week_start<p_monday and x.grade=b.grade and x.subject=b.subject and x.cancelled_at is null
   and extract(isodow from x.starts at time zone 'Asia/Kolkata')=extract(isodow from b.starts at time zone 'Asia/Kolkata')
   order by x.starts desc limit 1) prev on true);
end $$;

create or replace function public.cc_staff_week(p_monday date,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; w public.cc_weekly_sessions%rowtype; t timestamptz; n int:=0; managed boolean;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 or jsonb_typeof(p_rows) is distinct from 'array'
  or jsonb_array_length(p_rows) not between 1 and 140 then raise exception 'Invalid week or selection';end if;
 perform 1 from public.cc_memberships where user_id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by user_id for update;
 perform 1 from public.cc_managed_people where id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by id for update;
 for r in select * from jsonb_to_recordset(p_rows) as a(grade text,subject text,starts timestamptz,teacher uuid,meet text,version uuid,substitute boolean)
  order by grade,starts loop
  select b.starts into t from public.cc_batch_slots(p_monday) b where b.grade=r.grade and b.subject=r.subject and b.starts=r.starts;
  if not found then raise exception 'Unknown batch';end if;
  select * into w from public.cc_weekly_sessions x where x.starts=t and x.grade=r.grade
    and x.subject=r.subject and x.cancelled_at is null for update;
  if w.revision is distinct from r.version then raise exception 'Schedule changed' using errcode='40001';end if;
  if coalesce(w.starts,t)<=clock_timestamp() then raise exception 'Class already started';end if;
  managed:=exists(select from public.cc_managed_people m where m.id=r.teacher);
  if r.substitute and (coalesce(w.managed_lead,w.lead_teacher) is null or r.teacher=coalesce(w.managed_lead,w.lead_teacher)) then raise exception 'Invalid substitute';end if;
  if not exists(select from public.cc_batch_choices(r.grade,r.subject,coalesce(w.starts,t),coalesce(w.minutes,60),w.id)
    where id=r.teacher) then raise exception 'Teacher unavailable or ineligible' using errcode='23P01';end if;
  if w.id is null then
   w.id:=public.cc_book_weekly(r.grade,r.subject,t,60,r.meet);
  elsif r.meet is distinct from w.meet then raise exception 'Cancel and rebook to change rooms';end if;
  update public.cc_weekly_sessions set lead_teacher=case when r.substitute then w.lead_teacher when not managed then r.teacher end,
   managed_lead=case when r.substitute then w.managed_lead when managed then r.teacher end,
   cover_teacher=case when r.substitute and not managed then r.teacher end,
   managed_cover=case when r.substitute and managed then r.teacher end,revision=gen_random_uuid() where id=w.id;
  n:=n+1;
 end loop;
 return n;
end $$;

create or replace function public.cc_admission_rows(g text,who uuid)
returns table(subject text,state text,starts timestamptz,mode text,capacity int,enrolled int,held int,reason text,revision uuid)
language sql stable security definer set search_path='' set jit=off rows 10 as $$
 with materials as (select g=any(public.cc_study_classes()) as ready),
 seats as materialized (
 select c.subject,coalesce(r.mode,'open') as mode,coalesce(r.capacity,30) as capacity,r.revision,materials.ready,
  (select min(w.starts) from public.cc_weekly_sessions w
   where w.grade=g and w.subject=c.subject and w.cancelled_at is null and w.minutes=60
   and w.starts>now() and w.starts<=now()+interval '7 days'
   and w.meet ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
   and exists(select from public.cc_batch_choices(g,c.subject,w.starts,w.minutes,w.id) t
    where t.id=coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher))
   having count(distinct (w.starts at time zone 'Asia/Kolkata')::date)=2) as next_start,
  ((select count(*) from public.cc_managed_people p where p.kind='student' and not p.archived
   and g::int=any(p.grades) and c.subject=any(p.subjects))+
   (select count(*) from public.cc_memberships m where m.user_id is distinct from who
   and m.approved and m.paid_track=g and (m.expires_at is null or m.expires_at>now())
   and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=c.subject)))::int as occupied,
  (select count(*)::int from public.cc_seat_holds h where h.grade=g and h.person is distinct from who
   and (h.subject is null or h.subject=c.subject) and h.expires_at>now()
   and not exists(select from public.cc_memberships m where m.user_id=h.person and m.approved
    and m.paid_track=g and (m.expires_at is null or m.expires_at>now())
    and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=c.subject))) as pending
 from public.cc_subject_catalog() c cross join materials
 left join public.cc_admission_rules r on r.grade=c.grade and r.subject=c.subject where c.grade=g)
 select a.subject,
 case when not a.ready or a.mode='closed' then 'unavailable'
      when a.mode='soon' or a.next_start is null then 'soon'
      when a.occupied+a.pending>=a.capacity then 'full' else 'available' end,
 a.next_start,a.mode,a.capacity,a.occupied,a.pending,
 case when not a.ready then 'Study materials unavailable' when a.mode='closed' then 'Admissions paused'
      when a.mode='soon' then 'Waiting list only' when a.next_start is null then 'Needs two staffed one-hour classes in the next seven days'
      when a.occupied+a.pending>=a.capacity then 'No seats left' else 'Ready' end,a.revision
 from seats a
$$;

commit;
