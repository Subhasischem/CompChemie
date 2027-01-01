-- Apply after academic-operations.sql. School enrolments remain board-specific.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(21069,32);
lock table public.cc_exam_places, public.cc_weekly_sessions, public.cc_managed_people, public.cc_studio_payments in access exclusive mode;
-- Refuse to silently merge existing paid seats, waiting lists, attendance or rooms.
do $$
begin
 if exists(select from public.cc_exam_places) or exists(select from public.cc_weekly_sessions where board not in ('cb','wb','ic'))
 or exists(select from public.cc_managed_people where not boards <@ array['wb','cb','ic']::text[])
 or exists(select from public.cc_studio_payments where plan in ('neet','jee'))
 then raise exception 'Exam records changed. Reconcile before switching cohorts.';end if;
end $$;

alter table public.cc_exam_places drop constraint cc_exam_places_cohort_check,
 add constraint cc_exam_places_cohort_check check(cohort in ('neet','jee'));
alter table public.cc_studio_payments drop constraint cc_payment_plan_amount,
 add constraint cc_payment_plan_amount check(
 (plan in ('month','year','teacher','all') and amount in (99,999))
 or (plan in ('neet','jee') and amount=1499 and track in ('11','12') and board is null and subject is null));
alter table public.cc_weekly_sessions drop constraint cc_weekly_sessions_board_check,
 add constraint cc_weekly_sessions_board_check check(board in ('wb','cb','ic') or
 (board in ('neet','jee') and grade in ('11','12') and minutes=60 and
 (subject in ('Physics','Chemistry') or subject=case when board ='neet' then 'Biology' else 'Mathematics' end)));
alter table public.cc_managed_people drop constraint cc_managed_board_program,
 add constraint cc_managed_board_program check(array_position(boards,null) is null and
 ((cardinality(boards) between 1 and 3 and boards <@ array['wb','cb','ic']::text[] and (kind='teacher' or cardinality(boards)=1))
 or (kind='student' and cardinality(boards)=1 and boards[1] in ('neet','jee') and grades[1] in (11,12)
 and cardinality(subjects)=3 and subjects @> array['Physics','Chemistry',case when boards[1] ='neet' then 'Biology' else 'Mathematics' end])));

create or replace function public.cc_program_slots(cohort text,d date)
returns table(grade text,subject text,starts timestamptz)
language sql immutable set search_path='' as $$
 select * from public.cc_batch_slots(d) where cohort in ('wb','cb','ic')
 union all
 select g::text,s,((d+i)::timestamp+make_interval(hours=>16+n::int)) at time zone 'Asia/Kolkata'
 from generate_series(11,12) g cross join generate_series(0,4) i cross join
 unnest(array['Physics','Chemistry',case when cohort ='neet' then 'Biology' else 'Mathematics' end]) with ordinality subs(s,n)
 where cohort in ('neet','jee')
$$;

create or replace function public.cc_batch_choices(p_board text,g text,s text,t timestamptz,mins int,skip_id uuid)
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select p.person,p.mail from public.cc_lesson_people(g::int,t+make_interval(mins=>mins)) p
 where p.kind='teacher' and not public.cc_unavailable(p.person,t,mins) and exists(select from public.cc_teacher_applications app
   where app.user_id=p.person and app.reviewed_at is not null and (p_board in ('neet','jee') or public.cc_teaches_board(app.boards,p_board)))
 and exists(
  select from regexp_split_to_table(lower(p.description),'[,;/、，]') part
  where btrim(part)=lower(s) or (s='Mathematics' and btrim(part) in ('math','maths')))
 and not exists(select from public.cc_lessons l where l.teacher=p.person and l.cancelled_at is null
   and l.starts<t+make_interval(mins=>mins) and l.starts+make_interval(mins=>l.minutes)>t)
 and not exists(select from public.cc_weekly_sessions w where w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=p.person
   and w.cancelled_at is null and w.id is distinct from skip_id
   and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
 union all
 select m.id,m.label||' · Managed · '||left(m.id::text,6)
 from public.cc_managed_people m
 where m.kind='teacher' and not public.cc_unavailable(m.id,t,mins) and (p_board in ('neet','jee') or p_board=any(m.boards)) and not m.archived and g::int=any(m.grades) and s=any(m.subjects)
 and not exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
  and w.id is distinct from skip_id and w.cover_teacher is null
  and coalesce(w.managed_cover,w.managed_lead)=m.id
  and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
$$;

create or replace function public.cc_book_weekly(p_board text,p_class text,p_subject text,p_starts timestamptz,p_minutes integer,p_meet text)
returns uuid language plpgsql security definer set search_path='' as $$
declare slot uuid; local_start timestamp:=p_starts at time zone 'Asia/Kolkata';
begin
 if p_board is null or p_board not in ('wb','cb','ic','neet','jee') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_starts is null or not isfinite(p_starts) or p_starts<=now()
  or not exists(select from public.cc_subject_catalog() where grade=p_class and subject=p_subject)
 then raise exception 'Choose a listed class, subject and future time';end if;
 if p_minutes is distinct from 60 or not exists(
  select from public.cc_program_slots(p_board,date_trunc('week',local_start)::date) b
  where b.grade=p_class and b.subject=p_subject and b.starts=p_starts
 ) then raise exception 'Choose the one-hour IST slot for this subject' using errcode='23514';end if;
 if p_meet is null or p_meet !~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
 then raise exception 'Invalid Google Meet link' using errcode='22023';end if;

 -- Keep the original grade lock and serialize room checks across grades.
 perform pg_advisory_xact_lock(21067,p_class::integer);
 perform pg_advisory_xact_lock(21068,hashtext(p_meet));
 -- Even an earlier invitation can contain a still-usable Meet URL.
 if exists(select from public.cc_weekly_sessions w
  where w.meet=p_meet and (w.board<>p_board or w.grade<>p_class or w.subject<>p_subject))
 then raise exception 'Use a separate Meet room for each programme, class and subject' using errcode='22023';end if;
 if exists(select from public.cc_weekly_sessions w where w.board=p_board and w.grade=p_class and w.cancelled_at is null
  and w.starts<p_starts+interval '60 minutes' and p_starts<w.starts+make_interval(mins=>w.minutes))
 then raise exception 'Another subject is already scheduled at this time' using errcode='23P01';end if;
 insert into public.cc_weekly_sessions(board,grade,subject,starts,minutes,meet)
 values(p_board,p_class,p_subject,p_starts,p_minutes,p_meet) returning id into slot;
 return slot;
end $$;

create or replace function public.cc_batch_week(p_board text,p_monday date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_board is null or p_board not in ('wb','cb','ic','neet','jee') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 then raise exception 'Select a Monday';end if;
 return (select jsonb_agg(jsonb_build_object(
  'board',p_board,'grade',b.grade,'subject',b.subject,'starts',coalesce(w.starts,b.starts),'minutes',coalesce(w.minutes,60),
  'id',w.id,'version',w.revision,'teacher',coalesce(w.managed_lead,w.lead_teacher),'cover',coalesce(w.managed_cover,w.cover_teacher),
  'lead_label',coalesce(u.email,ml.label||' · Managed · '||left(ml.id::text,6)),
  'cover_label',coalesce(v.email,mc.label||' · Managed · '||left(mc.id::text,6)),
  'managed_count',(select count(*) from public.cc_managed_people m where not m.archived
    and m.kind='student' and p_board=any(m.boards) and b.grade::int=any(m.grades) and b.subject=any(m.subjects)),'attendance',w.attendance,'meet',w.meet,
  'prior_teacher',prev.lead_teacher,'prior_meet',prev.meet,
  'cancelled',w.id is null and exists(select from public.cc_weekly_sessions x
    where x.board=p_board and x.grade=b.grade and x.subject=b.subject and x.starts=b.starts and x.cancelled_at is not null),
  'choices',coalesce((select jsonb_agg(to_jsonb(c) order by c.label,c.id)
   from public.cc_batch_choices(p_board,b.grade,b.subject,coalesce(w.starts,b.starts),coalesce(w.minutes,60),w.id) c),'[]'::jsonb)
 ) order by b.grade::int,b.starts)
 from public.cc_program_slots(p_board,p_monday) b
 left join public.cc_weekly_sessions w on w.board=p_board and w.starts=b.starts and w.grade=b.grade
  and w.subject=b.subject and w.cancelled_at is null
 left join auth.users u on u.id=w.lead_teacher left join auth.users v on v.id=w.cover_teacher
 left join public.cc_managed_people ml on ml.id=w.managed_lead
 left join public.cc_managed_people mc on mc.id=w.managed_cover
 left join lateral (select coalesce(x.managed_lead,x.lead_teacher) as lead_teacher,x.meet from public.cc_weekly_sessions x
   where x.week_start<p_monday and x.board=p_board and x.grade=b.grade and x.subject=b.subject and x.cancelled_at is null
   and extract(isodow from x.starts at time zone 'Asia/Kolkata')=extract(isodow from b.starts at time zone 'Asia/Kolkata')
   order by x.starts desc limit 1) prev on true);
end $$;

create or replace function public.cc_staff_week(p_board text,p_monday date,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; w public.cc_weekly_sessions%rowtype; t timestamptz; n int:=0; managed boolean;
begin
 if p_board is null or p_board not in ('wb','cb','ic','neet','jee') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 or jsonb_typeof(p_rows) is distinct from 'array'
  or jsonb_array_length(p_rows) not between 1 and 140 then raise exception 'Invalid week or selection';end if;
 perform 1 from public.cc_memberships where user_id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by user_id for update;
 perform 1 from public.cc_managed_people where id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by id for update;
 for r in select * from jsonb_to_recordset(p_rows) as a(grade text,subject text,starts timestamptz,teacher uuid,meet text,version uuid,substitute boolean)
  order by grade,starts loop
  select b.starts into t from public.cc_program_slots(p_board,p_monday) b where b.grade=r.grade and b.subject=r.subject and b.starts=r.starts;
  if not found then raise exception 'Unknown batch';end if;
  select * into w from public.cc_weekly_sessions x where x.board=p_board and x.starts=t and x.grade=r.grade
    and x.subject=r.subject and x.cancelled_at is null for update;
  if w.revision is distinct from r.version then raise exception 'Schedule changed' using errcode='40001';end if;
  if coalesce(w.starts,t)<=clock_timestamp() then raise exception 'Class already started';end if;
  managed:=exists(select from public.cc_managed_people m where m.id=r.teacher);
  if r.substitute and (coalesce(w.managed_lead,w.lead_teacher) is null or r.teacher=coalesce(w.managed_lead,w.lead_teacher)) then raise exception 'Invalid substitute';end if;
  if not exists(select from public.cc_batch_choices(p_board,r.grade,r.subject,coalesce(w.starts,t),coalesce(w.minutes,60),w.id)
    where id=r.teacher) then raise exception 'Teacher unavailable or ineligible' using errcode='23P01';end if;
  if w.id is null then
   w.id:=public.cc_book_weekly(p_board,r.grade,r.subject,t,60,r.meet);
  elsif r.meet is distinct from w.meet then raise exception 'Cancel and rebook to change rooms';end if;
  update public.cc_weekly_sessions set lead_teacher=case when r.substitute then w.lead_teacher when not managed then r.teacher end,
   managed_lead=case when r.substitute then w.managed_lead when managed then r.teacher end,
   cover_teacher=case when r.substitute and not managed then r.teacher end,
   managed_cover=case when r.substitute and managed then r.teacher end,revision=gen_random_uuid() where id=w.id;
  n:=n+1;
 end loop;
 return n;
end $$;

create or replace function public.cc_exam_readiness(p_group text,p_grade text,who uuid)
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if p_group is null or p_group not in ('neet','jee') or p_grade is null or p_grade not in ('11','12')
 then raise invalid_parameter_value;end if;
 if public.cc_student_conflict(who,p_group,p_grade,null) then return 'conflict';end if;
 if public.cc_exam_count(p_group,p_grade,who)>=30 then return 'full';end if;
 if (select count(*) from public.cc_weekly_sessions w where w.board=p_group and w.grade=p_grade and w.cancelled_at is null
  and w.starts>now() and w.starts<=now()+interval '7 days' and w.minutes=60
  and exists(select from public.cc_batch_choices(w.board,w.grade,w.subject,w.starts,w.minutes,w.id) t
    where t.id=coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher)))<>15 then return 'soon';end if;
 return 'available';
end $$;

create or replace function public.cc_exam_confirm(p_user uuid,p_group text,p_grade text,p_expected timestamptz,p_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_exam_places%rowtype; ref text:=upper(btrim(p_reference)); renew boolean;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if ref is null or ref !~ '^[A-Z0-9-]{6,64}$' then raise invalid_parameter_value;end if;
 perform 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) for update;
 if not found or not exists(select from public.cc_student_accounts where user_id=p_user)
 or exists(select from public.cc_teacher_accounts where user_id=p_user)
 or exists(select from public.cc_memberships where user_id=p_user and not approved) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(21069,32);
 select * into prior from public.cc_exam_places where person=p_user for update;
 if not found or (prior.cohort,prior.grade,prior.updated_at) is distinct from (p_group,p_grade,p_expected)
 or prior.held_until is null then raise serialization_failure;end if;
 perform 1 from public.cc_weekly_sessions w where w.board=p_group and w.grade=p_grade and w.cancelled_at is null
 and w.starts>now() and w.starts<=now()+interval '7 days' for share;
 if public.cc_exam_readiness(p_group,p_grade,p_user)<>'available' then raise exception 'Batch no longer ready' using errcode='P3201';end if;
 renew:=coalesce(prior.expires_at>now(),false);
 insert into public.cc_studio_payments(member_id,verified_by,reference_digest,track,plan,board,amount,renewal)
 values(p_user,auth.uid(),sha256(convert_to(ref,'UTF8')),p_grade,p_group,null,1499,renew);
 update public.cc_exam_places set expires_at=greatest(now(),prior.expires_at)+interval '1 month',
  held_until=null,waiting=false,updated_at=clock_timestamp() where person=p_user;
end $$;

create or replace function public.cc_managed_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.kind='student' and not new.archived then
  perform pg_advisory_xact_lock(21069,32);
  if new.boards[1] in ('neet','jee') then
   if (tg_op='INSERT' or old.archived or old.boards<>new.boards or old.grades<>new.grades)
   and public.cc_exam_count(new.boards[1],new.grades[1]::text,null)>=30 then
    raise exception 'No remaining seats' using errcode='P3201';end if;
   return new;
  end if;
  for a in select * from public.cc_admission_rows(new.boards[1],new.grades[1]::text,null) r
   where r.subject=any(new.subjects) and r.enrolled+r.held>=r.capacity loop
   if tg_op='INSERT' or old.archived or old.boards<>new.boards or old.grades<>new.grades or not a.subject=any(old.subjects)
    then raise exception 'No remaining seats' using errcode='P3201';end if;
  end loop;
 end if;
 return new;
end $$;

create or replace function public.cc_save_managed(p_boards text[],p_id uuid,p_revision uuid,p_kind text,p_label text,
 p_grades int[],p_subjects text[],p_archived boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.cc_managed_people%rowtype; g int[]; s text[]; person uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_boards is null or array_ndims(p_boards) is distinct from 1
  or array_position(p_boards,null) is not null or not (p_boards <@ array['wb','cb','ic']::text[] or (p_kind='student' and p_boards[1] in ('neet','jee')))
  or cardinality(p_boards) not between 1 and 3 or (p_kind='student' and cardinality(p_boards)<>1)
 then raise invalid_parameter_value;end if;
 p_boards:=array(select distinct v from unnest(p_boards) v order by v);
 if p_kind is null or p_kind not in ('teacher','student') or p_archived is null or
   p_label is null or btrim(p_label)='' or cardinality(p_grades) not between 1 and 7
   or cardinality(p_subjects) not between 1 and 10 or p_grades is null or p_subjects is null
   or array_ndims(p_grades)<>1 or array_ndims(p_subjects)<>1 then raise invalid_parameter_value;end if;
 g:=array(select distinct x from unnest(p_grades) x order by x);
 s:=array(select distinct x from unnest(p_subjects) x order by x);
 if (p_kind='student' and cardinality(g)<>1) or exists(
  select from unnest(g) a cross join unnest(s) b where not exists(
    select from public.cc_subject_catalog() c where c.grade=a::text and c.subject=b))
 then raise invalid_parameter_value;end if;
 if p_id is null then
  if p_revision is not null or p_archived then raise invalid_parameter_value;end if;
  insert into public.cc_managed_people(boards,kind,label,grades,subjects,created_by,changed_by)
   values(p_boards,p_kind,btrim(p_label),g,s,auth.uid(),auth.uid()) returning id into person;
 else
  select * into prior from public.cc_managed_people where id=p_id for update;
  if not found or prior.revision is distinct from p_revision or prior.kind<>p_kind then
   raise exception 'Refresh the roster' using errcode='40001';end if;
  if p_kind='teacher' and exists(select from public.cc_weekly_sessions w where
   p_id in(w.managed_lead,w.managed_cover) and w.cancelled_at is null and
   w.starts+make_interval(mins=>w.minutes)>now() and
   (p_archived or not ((w.board in ('neet','jee') or w.board=any(p_boards)) and w.grade::int=any(g) and w.subject=any(s)))) then
   raise exception 'Reassign future or active classes first' using errcode='23503';end if;
  update public.cc_managed_people set boards=p_boards,label=btrim(p_label), grades=g, subjects=s,
   archived=p_archived,changed_at=clock_timestamp(),changed_by=auth.uid(),revision=gen_random_uuid()
   where id=p_id returning id into person;
 end if;
 return person;
end $$;

notify pgrst, 'reload schema';
commit;
