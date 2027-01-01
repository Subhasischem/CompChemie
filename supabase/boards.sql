-- After twice-weekly.sql. Do not infer live enrolments from editable profiles.
begin;
lock table public.cc_memberships, public.cc_weekly_sessions, public.cc_admission_rules,
 public.cc_admission_requests, public.cc_seat_holds, public.cc_managed_people,
 public.cc_studio_payments in access exclusive mode;
do $$
begin
 if exists(select from public.cc_memberships where paid_track is not null and paid_track<>'teacher')
 or exists(select from public.cc_studio_payments where track<>'teacher')
 then raise exception 'Assign existing student plans to boards before cutover';end if;
end $$;

-- Non-empty unclassified rosters, bookings, rules or requests stop this transaction.
alter table public.cc_memberships add column board text check(board in ('wb','cb','ic'));
alter table public.cc_studio_payments add column board text check(board in ('wb','cb','ic'));
alter table public.cc_weekly_sessions add column board text not null check(board in ('wb','cb','ic'));
alter table public.cc_admission_rules add column board text not null check(board in ('wb','cb','ic'));
alter table public.cc_admission_requests add column board text not null check(board in ('wb','cb','ic'));
alter table public.cc_seat_holds add column board text not null check(board in ('wb','cb','ic'));
alter table public.cc_managed_people add column boards text[] not null check(
 cardinality(boards) between 1 and 3 and boards <@ array['wb','cb','ic']::text[]
 and array_position(boards,null) is null and (kind='teacher' or cardinality(boards)=1));
alter table public.cc_admission_rules drop constraint cc_admission_rules_pkey,
 add primary key(board,grade,subject);
drop index public.cc_weekly_grade_start;
create unique index cc_weekly_board_start on public.cc_weekly_sessions(board,grade,starts) where cancelled_at is null;
drop index public.cc_wait_unique;
create unique index cc_wait_unique on public.cc_admission_requests(person,board,grade,coalesce(subject,''));
drop index public.cc_managed_unique;
create unique index cc_managed_unique on public.cc_managed_people(kind,lower(label),boards,grades,subjects) where not archived;

-- Normalize reviewed teacher qualifications. A teacher may cover multiple boards
-- but may never occupy two rooms at the same time, even across boards.
create function public.cc_teaches_board(description text, code text)
returns boolean language sql immutable set search_path='' as $$
 select exists(select from regexp_split_to_table(lower(description),'[,;/&、，]|[[:space:]]+and[[:space:]]+') part
 where btrim(part) in ('all','all boards') or case code
  when 'wb' then btrim(part) in ('wb','west bengal','west bengal board','wbbse','wbchse')
  when 'cb' then btrim(part)='cbse'
  when 'ic' then btrim(part) in ('icse','isc','cisce') else false end)
$$;
revoke all on function public.cc_teaches_board(text,text) from public,anon,authenticated;

drop function public.cc_batch_choices(text,text,timestamptz,int,uuid);

create or replace function public.cc_batch_choices(p_board text,g text,s text,t timestamptz,mins int,skip_id uuid)
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select p.person,p.mail from public.cc_lesson_people(g::int,t+make_interval(mins=>mins)) p
 where p.kind='teacher' and exists(select from public.cc_teacher_applications app
   where app.user_id=p.person and app.reviewed_at is not null and public.cc_teaches_board(app.boards,p_board))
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
 where m.kind='teacher' and p_board=any(m.boards) and not m.archived and g::int=any(m.grades) and s=any(m.subjects)
 and not exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
  and w.id is distinct from skip_id and w.cover_teacher is null
  and coalesce(w.managed_cover,w.managed_lead)=m.id
  and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
$$;

revoke all on function public.cc_batch_choices(text,text,text,timestamptz,int,uuid) from public,anon,authenticated;

drop function public.cc_book_weekly(text,text,timestamptz,integer,text);

create or replace function public.cc_book_weekly(p_board text,p_class text,p_subject text,p_starts timestamptz,p_minutes integer,p_meet text)
returns uuid language plpgsql security definer set search_path='' as $$
declare slot uuid; local_start timestamp:=p_starts at time zone 'Asia/Kolkata';
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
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
  where w.meet=p_meet and (w.board<>p_board or w.grade<>p_class or w.subject<>p_subject))
 then raise exception 'Use a separate Meet room for each board, grade and subject' using errcode='22023';end if;
 if exists(select from public.cc_weekly_sessions w where w.board=p_board and w.grade=p_class and w.cancelled_at is null
  and w.starts<p_starts+interval '60 minutes' and p_starts<w.starts+make_interval(mins=>w.minutes))
 then raise exception 'Another subject is already scheduled at this time' using errcode='23P01';end if;
 insert into public.cc_weekly_sessions(board,grade,subject,starts,minutes,meet)
 values(p_board,p_class,p_subject,p_starts,p_minutes,p_meet) returning id into slot;
 return slot;
end $$;

revoke all on function public.cc_book_weekly(text,text,text,timestamptz,integer,text) from public,anon,authenticated;

drop function public.cc_batch_week(date);

create or replace function public.cc_batch_week(p_board text,p_monday date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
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
 from public.cc_batch_slots(p_monday) b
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

revoke all on function public.cc_batch_week(text,date) from public,anon,authenticated;

grant execute on function public.cc_batch_week(text,date) to authenticated;

drop function public.cc_staff_week(date,jsonb);

create or replace function public.cc_staff_week(p_board text,p_monday date,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; w public.cc_weekly_sessions%rowtype; t timestamptz; n int:=0; managed boolean;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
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

revoke all on function public.cc_staff_week(text,date,jsonb) from public,anon,authenticated;

grant execute on function public.cc_staff_week(text,date,jsonb) to authenticated;

drop function public.cc_weekly_schedule();

create or replace function public.cc_weekly_schedule()
returns table(id uuid,grade text,topic text,starts timestamptz,minutes integer,meet text,board text)
language sql stable security definer set search_path='' as $$
 select w.id,w.grade,w.subject,w.starts,w.minutes,w.meet,w.board from public.cc_weekly_sessions w
 where w.cancelled_at is null and w.starts+make_interval(mins=>w.minutes)>now()
 and (public.cc_membership_admin() or (public.cc_membership_status()='active' and exists(
  select from public.cc_memberships m where m.user_id=auth.uid()
    and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
    and ((m.board=w.board and m.paid_track=w.grade and (m.weekly_plan='all' or
       (m.weekly_plan is distinct from 'all' and coalesce(m.weekly_subject,'Chemistry')=w.subject)))
       or (m.paid_track='teacher' and w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
       and exists(select from public.cc_batch_choices(w.board,w.grade,w.subject,w.starts,w.minutes,w.id) t where t.id=m.user_id)))
  ))) order by w.starts
$$;

revoke all on function public.cc_weekly_schedule() from public,anon,authenticated;

grant execute on function public.cc_weekly_schedule() to authenticated;

create or replace function public.cc_weekly_recipients(p_slot uuid)
returns table(user_id uuid,email text,digits text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select m.user_id,u.email::text,c.digits
 from public.cc_weekly_sessions w join public.cc_memberships m on
 ((m.paid_track='teacher' and w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
       and exists(select from public.cc_batch_choices(w.board,w.grade,w.subject,w.starts,w.minutes,w.id) t where t.id=m.user_id)) or (m.board=w.board and m.paid_track=w.grade and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=w.subject)))
 join public.cc_class_whatsapp c on c.user_id=m.user_id join auth.users u on u.id=m.user_id
 where w.id=p_slot and w.cancelled_at is null and w.starts>now() and m.approved
 and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end $$;

drop function public.cc_admission_rows(text,uuid);

create or replace function public.cc_admission_rows(p_board text,g text,who uuid)
returns table(subject text,state text,starts timestamptz,mode text,capacity int,enrolled int,held int,reason text,revision uuid)
language sql stable security definer set search_path='' set jit=off rows 10 as $$
 with materials as (select g=any(public.cc_study_classes()) as ready),
 seats as materialized (
 select c.subject,coalesce(r.mode,'open') as mode,coalesce(r.capacity,30) as capacity,r.revision,materials.ready,
  (select min(w.starts) from public.cc_weekly_sessions w
   where w.board=p_board and w.grade=g and w.subject=c.subject and w.cancelled_at is null and w.minutes=60
   and w.starts>now() and w.starts<=now()+interval '7 days'
   and w.meet ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
   and exists(select from public.cc_batch_choices(p_board,g,c.subject,w.starts,w.minutes,w.id) t
    where t.id=coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher))
   having count(distinct (w.starts at time zone 'Asia/Kolkata')::date)=2) as next_start,
  ((select count(*) from public.cc_managed_people p where p.kind='student' and p_board=any(p.boards) and not p.archived
   and g::int=any(p.grades) and c.subject=any(p.subjects))+
   (select count(*) from public.cc_memberships m where m.user_id is distinct from who
   and m.approved and m.board=p_board and m.paid_track=g and (m.expires_at is null or m.expires_at>now())
   and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=c.subject)))::int as occupied,
  (select count(*)::int from public.cc_seat_holds h where h.board=p_board and h.grade=g and h.person is distinct from who
   and (h.subject is null or h.subject=c.subject) and h.expires_at>now()
   and not exists(select from public.cc_memberships m where m.user_id=h.person and m.approved
    and m.board=p_board and m.paid_track=g and (m.expires_at is null or m.expires_at>now())
    and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=c.subject))) as pending
 from public.cc_subject_catalog() c cross join materials
 left join public.cc_admission_rules r on r.board=p_board and r.grade=c.grade and r.subject=c.subject where c.grade=g)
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

revoke all on function public.cc_admission_rows(text,text,uuid) from public,anon,authenticated;

drop function public.cc_plan_readiness(text,text,uuid);

create or replace function public.cc_plan_readiness(p_board text,g text,s text,who uuid)
returns text language sql stable security definer set search_path='' as $$
 select case when count(*)<>case when s is null then 10 else 1 end or bool_or(a.state='unavailable') then 'unavailable'
  when bool_or(a.state='full') then 'full' when bool_or(a.state='soon') then 'soon' else 'available' end
 from public.cc_admission_rows(p_board,g,who) a where s is null or a.subject=s
$$;

revoke all on function public.cc_plan_readiness(text,text,text,uuid) from public,anon,authenticated;

drop function public.cc_admissions(text,uuid);

create or replace function public.cc_admissions(p_board text,p_grade text,p_person uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.cc_membership_admin() is true; who uuid:=coalesce(p_person,auth.uid()); result jsonb;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if p_person is not null and not admin then raise insufficient_privilege;end if;
 if p_grade is null or p_grade !~ '^([6-9]|1[012])$' then raise invalid_parameter_value;end if;
 select jsonb_agg(case when admin then to_jsonb(a) else
   jsonb_build_object('subject',a.subject,'state',a.state,'starts',case when a.state='available' then a.starts end)
   end order by a.subject) into result from public.cc_admission_rows(p_board,p_grade,who) a;
 return jsonb_build_object('rows',result,'board',p_board,'grade',p_grade,'hold',
  (select jsonb_build_object('subject',coalesce(h.subject,'*'),'expires',h.expires_at) from public.cc_seat_holds h
   where h.person=auth.uid() and h.board=p_board and h.grade=p_grade and h.expires_at>now()),'waiting',
  coalesce((select jsonb_agg(coalesce(w.subject,'*')) from public.cc_admission_requests w
    where w.person=auth.uid() and w.board=p_board and w.grade=p_grade),'[]'::jsonb));
end $$;

revoke all on function public.cc_admissions(text,text,uuid) from public,anon,authenticated;

grant execute on function public.cc_admissions(text,text,uuid) to anon,authenticated;

drop function public.cc_set_admissions(text,jsonb);

create or replace function public.cc_set_admissions(p_board text,p_grade text,p_changes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r record; prior uuid;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 10
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(21069,32);
 for r in select * from jsonb_to_recordset(p_changes) a(subject text,mode text,capacity int,revision uuid) loop
  if not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and c.subject=r.subject)
   or (r.capacity is not null and r.capacity not between 1 and 30) then raise invalid_parameter_value;end if;
  select x.revision into prior from public.cc_admission_rules x where x.board=p_board and x.grade=p_grade and x.subject=r.subject;
  if prior is distinct from r.revision then raise serialization_failure;end if;
  insert into public.cc_admission_rules(board,grade,subject,mode,capacity,changed_by)
   values(p_board,p_grade,r.subject,r.mode,coalesce(r.capacity,30),auth.uid())
   on conflict(board,grade,subject) do update set mode=excluded.mode,capacity=excluded.capacity,
    changed_by=auth.uid(),changed_at=now(),revision=gen_random_uuid();
 end loop;
end $$;

revoke all on function public.cc_set_admissions(text,text,jsonb) from public,anon,authenticated;

grant execute on function public.cc_set_admissions(text,text,jsonb) to authenticated;

drop function public.cc_admission_action(text,text,text,text);

create or replace function public.cc_admission_action(p_board text,p_grade text,p_plan text,p_subject text,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare person_id uuid:=auth.uid(); prior public.cc_memberships%rowtype; ready text; until_time timestamptz;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if person_id is null or public.cc_membership_status() not in ('pending','expired','active','unassigned')
  or not exists(select from public.cc_student_accounts where user_id=person_id)
  or exists(select from public.cc_teacher_accounts where user_id=person_id)
 then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('all','month','year') or (p_plan='all')<>(p_subject is null)
  or not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and (p_subject is null or c.subject=p_subject))
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(21069,32);
 if p_action='leave' then
  delete from public.cc_admission_requests where person=person_id and board=p_board and grade=p_grade and subject is not distinct from p_subject;
  return jsonb_build_object('result','left');
 end if;
 ready:=public.cc_plan_readiness(p_board,p_grade,p_subject,person_id);
 if p_action='join' and ready in ('soon','full') then
  insert into public.cc_admission_requests(person,board,grade,subject,plan) values(person_id,p_board,p_grade,p_subject,p_plan)
   on conflict do nothing;
  return jsonb_build_object('result','joined');
 end if;
 if p_action='reserve' and ready='available' then
  select * into prior from public.cc_memberships where user_id=person_id;
  if prior.approved and (prior.expires_at is null or prior.expires_at>now()) and
    (prior.expires_at is null or prior.board is distinct from p_board or prior.paid_track is distinct from p_grade or
     coalesce(prior.weekly_plan='all',false)<>(p_plan='all') or
     (p_plan<>'all' and coalesce(prior.weekly_subject,'Chemistry')<>p_subject))
  then raise exception 'Renew the same coverage' using errcode='22023';end if;
  delete from public.cc_seat_holds where expires_at<=now();
  until_time:=now()+interval '15 minutes';
  insert into public.cc_seat_holds(person,board,grade,subject,expires_at) values(person_id,p_board,p_grade,p_subject,until_time)
   on conflict(person) do update set board=excluded.board,grade=excluded.grade,subject=excluded.subject,expires_at=excluded.expires_at;
  return jsonb_build_object('result','reserved','expires',until_time);
 end if;
 raise exception 'Availability changed' using errcode='P3201';
end $$;

revoke all on function public.cc_admission_action(text,text,text,text,text) from public,anon,authenticated;

grant execute on function public.cc_admission_action(text,text,text,text,text) to authenticated;

drop function public.cc_admission_queue(text,int);

create or replace function public.cc_admission_queue(p_board text,p_grade text,p_offset int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 then raise invalid_parameter_value;end if;
 return (with queue as (
  select w.id,w.plan,w.subject,w.requested_at,u.email from public.cc_admission_requests w
  join auth.users u on u.id=w.person where w.board=p_board and w.grade=p_grade
 ),page as (select * from queue order by requested_at,id limit 20 offset p_offset)
 select jsonb_build_object('total',(select count(*) from queue),'people',
  coalesce((select jsonb_agg(page order by requested_at,id) from page),'[]'::jsonb)));
end $$;

revoke all on function public.cc_admission_queue(text,text,int) from public,anon,authenticated;

grant execute on function public.cc_admission_queue(text,text,int) to authenticated;

create or replace function public.cc_managed_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.kind='student' and not new.archived then
  perform pg_advisory_xact_lock(21069,32);
  for a in select * from public.cc_admission_rows(new.boards[1],new.grades[1]::text,null) r
   where r.subject=any(new.subjects) and r.enrolled+r.held>=r.capacity loop
   if tg_op='INSERT' or old.archived or old.boards<>new.boards or old.grades<>new.grades or not a.subject=any(old.subjects)
    then raise exception 'No remaining seats' using errcode='P3201';end if;
  end loop;
 end if;
 return new;
end $$;

drop function public.cc_save_managed(uuid,uuid,text,text,int[],text[],boolean);

create or replace function public.cc_save_managed(p_boards text[],p_id uuid,p_revision uuid,p_kind text,p_label text,
 p_grades int[],p_subjects text[],p_archived boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.cc_managed_people%rowtype; g int[]; s text[]; person uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_boards is null or array_ndims(p_boards) is distinct from 1
  or array_position(p_boards,null) is not null or not (p_boards <@ array['wb','cb','ic']::text[])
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
   (p_archived or not (w.board=any(p_boards) and w.grade::int=any(g) and w.subject=any(s)))) then
   raise exception 'Reassign future or active classes first' using errcode='23503';end if;
  update public.cc_managed_people set boards=p_boards,label=btrim(p_label), grades=g, subjects=s,
   archived=p_archived,changed_at=clock_timestamp(),changed_by=auth.uid(),revision=gen_random_uuid()
   where id=p_id returning id into person;
 end if;
 return person;
end $$;

revoke all on function public.cc_save_managed(text[],uuid,uuid,text,text,int[],text[],boolean) from public,anon,authenticated;

grant execute on function public.cc_save_managed(text[],uuid,uuid,text,text,int[],text[],boolean) to authenticated;

drop function public.cc_managed_directory(text,text,boolean,int,text,int);

create or replace function public.cc_managed_directory(p_board text,p_kind text,p_search text,p_archived boolean,
 p_grade int,p_subject text,p_offset int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or length(p_search)>80 then raise invalid_parameter_value;end if;
 return (with matches as (
  select id,kind,label,boards,grades,subjects,archived,revision,changed_at
  from public.cc_managed_people
  where (p_board is null or p_board=any(boards)) and archived=p_archived and (p_kind='' or kind=p_kind)
   and (p_search='' or strpos(lower(label),lower(p_search))>0)
   and (p_grade is null or p_grade=any(grades)) and (p_subject is null or p_subject=any(subjects))
 ), page as (select * from matches order by changed_at desc,id limit 20 offset p_offset)
 select jsonb_build_object('teachers',count(*) filter(where kind='teacher'),
 'students',count(*) filter(where kind='student'),'total',count(*),
 'people',coalesce((select jsonb_agg(page order by changed_at desc,id) from page),'[]'::jsonb))
 from matches);
end $$;

revoke all on function public.cc_managed_directory(text,text,text,boolean,int,text,int) from public,anon,authenticated;

grant execute on function public.cc_managed_directory(text,text,text,boolean,int,text,int) to authenticated;

drop function public.cc_confirm_student_plan(uuid,text,text,text,timestamptz);

create or replace function public.cc_confirm_student_plan(p_board text,p_user uuid,p_track text,p_plan text,p_subject text,p_expected_expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('month','year','all','keep')
  or (p_track=any(public.cc_study_classes())) is not true then raise exception 'Invalid class or plan';end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Membership changed. Refresh first.';end if;
 if (p_plan='keep' or (prior.approved and (prior.expires_at is null or prior.expires_at>now())))
    and prior.board is distinct from p_board then raise invalid_parameter_value;end if;
 if exists(select from public.cc_seat_holds h where h.person=p_user and h.expires_at>now()
    and h.board<>p_board) then raise exception 'Check the reserved board' using errcode='P3201';end if;
 -- Approval remains authoritative even after a hold expires. Lock the
 -- scheduled sessions against cancellation for the duration of this write.
 if p_plan<>'keep' or prior.paid_track is distinct from p_track then
  perform pg_advisory_xact_lock(21069,32);
  perform 1 from public.cc_weekly_sessions w where w.board=p_board and w.grade=p_track and w.cancelled_at is null
   and w.starts>now() and w.starts<=now()+interval '7 days' order by w.id for share;
  if public.cc_plan_readiness(p_board,p_track,case when p_plan='keep' then
    case when prior.weekly_plan='all' then null else coalesce(prior.weekly_subject,'Chemistry') end
   else p_subject end,p_user) is distinct from 'available'
   then raise exception 'Admissions unavailable' using errcode='P3201';end if;
 end if;
 if p_plan='keep' then
  if prior.paid_track='teacher' or prior.paid_track is null then raise insufficient_privilege;end if;
  if prior.weekly_plan='all' then
   if (select count(*) from public.cc_subject_catalog() where grade=p_track)<>10 then raise exception 'Bundle unavailable';end if;
  elsif not exists(select from public.cc_subject_catalog() where grade=p_track and subject=coalesce(prior.weekly_subject,'Chemistry')) then raise exception 'Subject unavailable';end if;
  perform public.cc_confirm_payment(p_user,p_track,true);return;
 end if;
 if p_plan='all' then
  if p_subject is not null or (select count(*) from public.cc_subject_catalog() where grade=p_track)<>10 then raise exception 'Bundle unavailable';end if;
 elsif not exists(select from public.cc_subject_catalog() where grade=p_track and subject=p_subject) then
  raise exception 'Select one offered subject';
 end if;
 -- Never convert prepaid time for one subject into a longer all-subject term.
 if prior.approved and (prior.expires_at is null or prior.expires_at>now()) and
  (prior.expires_at is null or prior.paid_track is distinct from p_track or
   coalesce(prior.weekly_plan='all',false)<>(p_plan='all') or
   (p_plan<>'all' and coalesce(prior.weekly_subject,'Chemistry') is distinct from p_subject))
 then raise exception 'Change coverage after the current term ends';end if;
 if p_plan='year' then perform public.cc_confirm_annual(p_user,p_track);
 else perform public.cc_confirm_payment(p_user,p_track,false);end if;
 delete from public.cc_seat_holds where person=p_user;
 delete from public.cc_admission_requests where person=p_user and board=p_board and grade=p_track
  and (p_plan='all' or subject=p_subject);
 update public.cc_memberships set board=p_board,weekly_plan=p_plan,weekly_subject=p_subject where user_id=p_user;
end $$;

revoke all on function public.cc_confirm_student_plan(text,uuid,text,text,text,timestamptz) from public,anon,authenticated;

grant execute on function public.cc_confirm_student_plan(text,uuid,text,text,text,timestamptz) to authenticated;

drop function public.cc_studio_confirm(uuid,text,text,text,timestamptz,text);

create or replace function public.cc_studio_confirm(p_board text,p_user uuid,p_track text,p_plan text,p_subject text,
 p_expected_expiry timestamptz,p_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare
 prior public.cc_memberships%rowtype;
 ref text:=upper(regexp_replace(p_reference,'[[:space:]]','','g'));
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if ref is null or ref !~ '^[A-Z0-9-]{6,64}$' or p_plan is null or
    p_plan not in ('month','year','all','teacher') then raise exception 'Invalid reference or plan'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Refresh membership'; end if;
 if p_plan='teacher' then
  if p_board is not null or p_track is distinct from 'teacher' or p_subject is not null then raise exception 'Invalid teacher plan'; end if;
  perform public.cc_confirm_teacher(p_user,true);
 else
  perform public.cc_confirm_student_plan(p_board,p_user,p_track,p_plan,p_subject,p_expected_expiry);
 end if;
 insert into public.cc_studio_payments(board,member_id,verified_by,reference_digest,track,plan,subject,amount,renewal)
 values(p_board,p_user,auth.uid(),sha256(convert_to(ref,'UTF8')),p_track,p_plan,p_subject,
        case when p_plan='month' then 99 else 999 end,
        coalesce(prior.approved and prior.expires_at>now(),false));
end $$;

revoke all on function public.cc_studio_confirm(text,uuid,text,text,text,timestamptz,text) from public,anon,authenticated;

grant execute on function public.cc_studio_confirm(text,uuid,text,text,text,timestamptz,text) to authenticated;

create or replace function public.cc_studio_directory(p_search text,p_role text,p_state text,p_grade text,p_offset integer,p_people boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_offset is null or p_offset<0 or length(p_search)>200 then raise exception 'Invalid search'; end if;
 return (
 with accounts as (
  select u.id user_id,u.email::text email,u.created_at,
   u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) verified,
   coalesce(m.approved,false) approved,m.expires_at,m.paid_track,
   case when t.user_id is not null then 'teacher' when s.user_id is not null or m.paid_track is not null
    then 'student' else 'unassigned' end as kind,
   a.user_id is not null applied,a.reviewed_at is not null reviewed,
   case when m.user_id is not null and not m.approved then 'revoked'
        when not coalesce(m.approved,false) then 'pending'
        when m.expires_at<=now() then 'expired'
        when m.paid_track is null then 'unassigned' else 'active' end membership,
   m.board,m.weekly_subject,m.weekly_plan
  from auth.users u left join public.cc_memberships m on m.user_id=u.id
  left join public.cc_teacher_accounts t on t.user_id=u.id
  left join public.cc_student_accounts s on s.user_id=u.id
  left join public.cc_teacher_applications a on a.user_id=u.id
  where not exists(select from public.cc_traffic_admins ad where ad.user_id=u.id)
 ), people as (
  select *,case when not verified then 'unverified' else membership end as state,
   verified and kind='teacher' and applied and not reviewed as needs_review
  from accounts
 ), matches as (
  select * from people where (p_role='' or kind=p_role)
   and (p_state='' or state=p_state or (p_state='review' and needs_review)
        or (p_state='expiring' and state='active' and expires_at<=now()+interval '7 days'))
   and (p_grade='' or paid_track=p_grade)
   and (p_search='' or strpos(lower(coalesce(email,'')),lower(p_search))>0)
 ), page as (select * from matches where p_people order by needs_review desc,created_at desc,user_id limit 20 offset p_offset)
 select jsonb_build_object('total',(select count(*) from matches),
  'people',coalesce((select jsonb_agg(page order by needs_review desc,created_at desc,user_id) from page),'[]'),
  'students',count(*) filter(where kind='student' and state='active'),
  'teachers',count(*) filter(where kind='teacher' and state='active'),
  'pending',count(*) filter(where state='pending' and kind='student'),
  'review',count(*) filter(where needs_review),
  'expiring',count(*) filter(where state='active' and expires_at<=now()+interval '7 days'),
  'mix',jsonb_build_object('Monthly',count(*) filter(where state='active' and weekly_plan='month'),
   'Annual',count(*) filter(where state='active' and weekly_plan='year'),
   'All subjects',count(*) filter(where state='active' and weekly_plan='all'),
   'Legacy',count(*) filter(where state='active' and kind='student' and weekly_plan is null)),
  'registrations',(select count(*) from people)
 ) from people
 );
end $$;

create or replace function public.cc_studio_report(p_month date,p_offset integer,p_receipts boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 first_day date:=date_trunc('month',now() at time zone 'Asia/Kolkata')::date;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_month is null or extract(day from p_month)<>1 or p_month>first_day or
    p_offset is null or p_offset<0 then raise exception 'Invalid period';end if;
 return (
 with periods as (
  select d::date as month_start,d at time zone 'Asia/Kolkata' as lo,
   (d+interval '1 month') at time zone 'Asia/Kolkata' as hi
  from generate_series(p_month::timestamp-interval '5 months',p_month::timestamp,interval '1 month') d
 ), trends as (
  select month_start,
   (select count(*) from auth.users u where u.created_at>=lo and u.created_at<hi
    and not exists(select from public.cc_traffic_admins ad where ad.user_id=u.id)) as registrations,
   count(p.id) as payments,coalesce(sum(p.amount),0) as gross,
   count(p.id) filter(where p.renewal) as renewals
  from periods left join public.cc_studio_payments p on p.verified_at>=lo and p.verified_at<hi
  group by month_start,lo,hi
 ), receipts as (
  select p.id,p.verified_at,p.board,p.track,p.subject,p.plan,p.amount,p.renewal,
   u.email as member_email,v.email as admin_email
  from public.cc_studio_payments p
  left join auth.users u on u.id=p.member_id left join auth.users v on v.id=p.verified_by
  join periods on month_start=p_month and p.verified_at>=lo and p.verified_at<hi
  where p_receipts
  order by p.verified_at desc,p.id desc limit 20 offset p_offset
 )
 select jsonb_build_object('trends',(select jsonb_agg(trends order by month_start) from trends),
  'receipts',coalesce((select jsonb_agg(receipts order by verified_at desc,id desc) from receipts),'[]'))
 );
end $$;

drop function public.cc_subject_plans(uuid[]);

create or replace function public.cc_subject_plans(p_users uuid[])
returns table(user_id uuid,grade text,board text,plan text,subject text)
language sql stable security definer set search_path='' as $$
 select m.user_id,m.paid_track,m.board,coalesce(m.weekly_plan,'legacy'),
   case when m.weekly_plan is null then 'Chemistry' else m.weekly_subject end
 from public.cc_memberships m where m.paid_track ~ '^([6-9]|1[012])$'
 and m.approved and (m.expires_at is null or m.expires_at>now())
 and m.user_id=any(p_users)
 and (public.cc_membership_admin() or (m.user_id=auth.uid() and public.cc_membership_status()='active'))
$$;

revoke all on function public.cc_subject_plans(uuid[]) from public,anon,authenticated;

grant execute on function public.cc_subject_plans(uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
