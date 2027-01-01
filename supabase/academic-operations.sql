-- Academic operations. Run once after entrance.sql.
begin;
create table public.cc_time_off(
 teacher uuid not null, starts timestamptz not null, primary key(teacher,starts)
);
alter table public.cc_time_off enable row level security;
revoke all on public.cc_time_off from public,anon,authenticated;

create function public.cc_unavailable(person uuid,t timestamptz,mins int)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.cc_time_off b where b.teacher=person
  and b.starts<t+make_interval(mins=>mins) and b.starts+interval '1 hour'>t)
$$;

-- Only a verified active teacher can see or change their own availability.
-- Admins can also manage teachers who have no login.
create function public.cc_ops_teachers()
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(u.email::text,'Teacher') from public.cc_memberships m
 join auth.users u on u.id=m.user_id join public.cc_teacher_applications t on t.user_id=u.id
 where (public.cc_membership_admin() or auth.uid()=m.user_id) and m.approved and m.paid_track='teacher'
 and (m.expires_at is null or m.expires_at>now()) and t.reviewed_at is not null
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 union all select m.id,m.label||' · Managed · '||left(m.id::text,6)
 from public.cc_managed_people m where public.cc_membership_admin() and m.kind='teacher' and not m.archived
$$;

create function public.cc_availability(p_date date,p_teacher uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid; d date:=date_trunc('week',p_date)::date;
begin
 if auth.uid() is null or d is null or not isfinite(d) then raise insufficient_privilege;end if;
 select id into who from public.cc_ops_teachers() where p_teacher is null or id=p_teacher order by label,id limit 1;
 if who is null and (p_teacher is not null or public.cc_membership_admin() is not true) then raise insufficient_privilege;end if;
 return jsonb_build_object('teacher',who,'monday',d,'people',(select coalesce(jsonb_agg(t order by label,id),'[]') from public.cc_ops_teachers() t),
 'slots',(select jsonb_agg(jsonb_build_object('starts',t,'blocked',public.cc_unavailable(who,t,60),
  'busy',case when exists(select from public.cc_lessons l where l.teacher=who and l.cancelled_at is null
   and l.starts<t+interval '1 hour' and l.starts+make_interval(mins=>l.minutes)>t) then 'Private lesson'
  else (select upper(w.board)||' · Class '||w.grade||' · '||w.subject from public.cc_weekly_sessions w where w.cancelled_at is null
   and coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher)=who and w.starts<t+interval '1 hour'
   and w.starts+make_interval(mins=>w.minutes)>t limit 1) end) order by t)
  from (select ((d+i)::timestamp+make_interval(hours=>h)) at time zone 'Asia/Kolkata' t from generate_series(0,4) i cross join generate_series(17,20) h) x));
end $$;

create function public.cc_set_availability(p_teacher uuid,p_starts timestamptz,p_block boolean)
returns void language plpgsql security definer set search_path='' as $$
declare local_time timestamp:=p_starts at time zone 'Asia/Kolkata';
begin
 if p_block is null or p_starts is null or not isfinite(p_starts) or p_starts<=now()
 or extract(isodow from local_time)>5 or extract(hour from local_time) not between 17 and 20
 or date_trunc('hour',local_time)<>local_time then raise invalid_parameter_value;end if;
 perform 1 from public.cc_memberships where user_id=p_teacher for update;
 perform 1 from public.cc_managed_people where id=p_teacher for update;
 if not exists(select from public.cc_ops_teachers() where id=p_teacher) then raise insufficient_privilege;end if;
 if p_block then
  if exists(select from public.cc_weekly_sessions w where w.cancelled_at is null and
   coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher)=p_teacher
   and w.starts<p_starts+interval '1 hour' and w.starts+make_interval(mins=>w.minutes)>p_starts)
  or exists(select from public.cc_lessons l where l.teacher=p_teacher and l.cancelled_at is null
   and l.starts<p_starts+interval '1 hour' and l.starts+make_interval(mins=>l.minutes)>p_starts)
  then raise exception 'Reassign this booking before blocking the hour' using errcode='23P01';end if;
  insert into public.cc_time_off values(p_teacher,p_starts) on conflict do nothing;
 else delete from public.cc_time_off where teacher=p_teacher and starts=p_starts;end if;
end $$;

-- Recurring commitments, including seats temporarily held during UPI checkout.
create function public.cc_commitments(who uuid,d date)
returns table(program text,starts timestamptz,until_time timestamptz)
language sql stable security definer set search_path='' as $$
 with scope(b,g,s,until_time) as (
  select m.board,m.paid_track,case when m.weekly_plan='all' then null else coalesce(m.weekly_subject,'Chemistry') end,
    coalesce(m.expires_at,'infinity'::timestamptz) from public.cc_memberships m
   where m.user_id=who and m.approved and m.board is not null and (m.expires_at>now() or m.expires_at is null)
  union all select h.board,h.grade,h.subject,'infinity'::timestamptz from public.cc_seat_holds h where h.person=who and h.expires_at>now()
  union all select e.cohort,e.grade,null,case when e.held_until>now() then 'infinity'::timestamptz else e.expires_at end
   from public.cc_exam_places e where e.person=who and (e.expires_at>now() or e.held_until>now()))
 select x.b,p.starts,x.until_time from scope x cross join lateral public.cc_program_slots(x.b,d) p
 where p.grade=x.g and (x.s is null or x.s=p.subject)
$$;

create function public.cc_student_conflict(who uuid,program_id text,g text,s text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare d date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
begin
 if who is null then return false;end if;
 -- Same-family renewals and changes of selection do not count as another plan.
 if exists(select from public.cc_commitments(who,d) a join public.cc_program_slots(program_id,d) b on b.starts=a.starts
  where b.grade=g and (s is null or b.subject=s) and (length(program_id)=2)<>(length(a.program)=2)
  and a.starts+case when a.starts<=now() then interval '7 days' else interval '0' end<a.until_time) then return true;end if;
 return exists(select from public.cc_lessons l cross join lateral public.cc_program_slots(program_id,date_trunc('week',l.starts at time zone 'Asia/Kolkata')::date) b
  where l.student=who and l.cancelled_at is null and b.grade=g and (s is null or b.subject=s)
   and b.starts>now() and b.starts<l.starts+make_interval(mins=>l.minutes) and b.starts+interval '1 hour'>l.starts);
end $$;

create function public.cc_guard_lesson_time() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cancelled_at is not null then return new;end if;
 perform pg_advisory_xact_lock(21069,32);
 if public.cc_unavailable(new.teacher,new.starts,new.minutes)
 or exists(select from public.cc_commitments(new.student,date_trunc('week',new.starts at time zone 'Asia/Kolkata')::date) a
 where a.starts<a.until_time and a.starts<new.starts+make_interval(mins=>new.minutes) and a.starts+interval '1 hour'>new.starts)
 then raise exception 'Teacher or student unavailable at this time' using errcode='23P01';end if;
 return new;
end $$;
create trigger cc_student_lesson_time before insert or update of starts,minutes,teacher,student,cancelled_at on public.cc_lessons
 for each row execute function public.cc_guard_lesson_time();

create or replace function public.cc_batch_choices(p_board text,g text,s text,t timestamptz,mins int,skip_id uuid)
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select p.person,p.mail from public.cc_lesson_people(g::int,t+make_interval(mins=>mins)) p
 where p.kind='teacher' and not public.cc_unavailable(p.person,t,mins) and exists(select from public.cc_teacher_applications app
   where app.user_id=p.person and app.reviewed_at is not null and public.cc_teaches_board(app.boards,right(p_board,2)))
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
 where m.kind='teacher' and not public.cc_unavailable(m.id,t,mins) and right(p_board,2)=any(m.boards) and not m.archived and g::int=any(m.grades) and s=any(m.subjects)
 and not exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
  and w.id is distinct from skip_id and w.cover_teacher is null
  and coalesce(w.managed_cover,w.managed_lead)=m.id
  and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
$$;

create or replace function public.cc_admission_rows(p_board text,g text,who uuid)
returns table(subject text,state text,starts timestamptz,mode text,capacity int,enrolled int,held int,reason text,revision uuid)
language sql stable security definer set search_path='' set jit=off rows 10 as $$
 with materials as (select g=any(public.cc_study_classes()) as ready),
 seats as materialized (
 select c.subject,public.cc_student_conflict(who,p_board,g,c.subject) clash,coalesce(r.mode,'open') as mode,coalesce(r.capacity,30) as capacity,r.revision,materials.ready,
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
 case when a.clash then 'conflict' when not a.ready or a.mode='closed' then 'unavailable'
      when a.mode='soon' or a.next_start is null then 'soon'
      when a.occupied+a.pending>=a.capacity then 'full' else 'available' end,
 a.next_start,a.mode,a.capacity,a.occupied,a.pending,
 case when a.clash then 'Timetable conflict' when not a.ready then 'Study materials unavailable' when a.mode='closed' then 'Admissions paused'
      when a.mode='soon' then 'Waiting list only' when a.next_start is null then 'Needs two staffed one-hour classes in the next seven days'
      when a.occupied+a.pending>=a.capacity then 'No seats left' else 'Ready' end,a.revision
 from seats a
$$;

create or replace function public.cc_plan_readiness(p_board text,g text,s text,who uuid)
returns text language sql stable security definer set search_path='' as $$
 select case when bool_or(a.state='conflict') then 'conflict' when count(*)<>case when s is null then 10 else 1 end or bool_or(a.state='unavailable') then 'unavailable'
  when bool_or(a.state='full') then 'full' when bool_or(a.state='soon') then 'soon' else 'available' end
 from public.cc_admission_rows(p_board,g,who) a where s is null or a.subject=s
$$;

create or replace function public.cc_exam_readiness(p_group text,p_grade text,who uuid)
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if p_group is null or p_group !~ '^(neet|jee)-(wb|cb|ic)$' or p_grade is null or p_grade not in ('11','12')
 then raise invalid_parameter_value;end if;
 if public.cc_student_conflict(who,p_group,p_grade,null) then return 'conflict';end if;
 if public.cc_exam_count(p_group,p_grade,who)>=30 then return 'full';end if;
 if (select count(*) from public.cc_weekly_sessions w where w.board=p_group and w.grade=p_grade and w.cancelled_at is null
  and w.starts>now() and w.starts<=now()+interval '7 days' and w.minutes=60
  and exists(select from public.cc_batch_choices(w.board,w.grade,w.subject,w.starts,w.minutes,w.id) t
    where t.id=coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher)))<>15 then return 'soon';end if;
 return 'available';
end $$;

-- Keep the register for each dated class independent of later membership changes.
-- Private method, no Meet URLs in registers, receipts or notifications.
create view public.cc_ops_classes with (security_invoker=true) as
 select w.id slot,w.grade,w.subject topic,w.board,w.starts,w.minutes,w.cancelled_at,
 case when w.managed_cover is null then coalesce(w.cover_teacher,w.lead_teacher) end teacher,
 coalesce(w.managed_cover,w.cover_teacher) is not null as substitute,null::uuid student
 from public.cc_weekly_sessions w
 union all select l.id,l.grade::text,l.topic,null,l.starts,l.minutes,l.cancelled_at,l.teacher,false,l.student
 from public.cc_lessons l;
revoke all on public.cc_ops_classes from public,anon,authenticated;

create table public.cc_student_register(
 slot uuid not null,person uuid not null,managed boolean not null default false,
 checked_in timestamptz,verdict text check(verdict in ('present','absent','excused')),
 marked_at timestamptz,marked_by uuid,revision uuid not null default gen_random_uuid(),
 primary key(slot,person)
);
create index cc_student_history on public.cc_student_register(person,slot);
alter table public.cc_student_register enable row level security;
revoke all on public.cc_student_register from public,anon,authenticated;

create function public.cc_sync_register(p_slot uuid,p_person uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 -- Reconcile only current and future rows. Do not re-create a past roster from today's plan.
 with sessions as materialized (
  select *,starts+make_interval(mins=>minutes) finish from public.cc_ops_classes
  where cancelled_at is null and starts+make_interval(mins=>minutes)>now() and (p_slot is null or slot=p_slot)
 ), entitled as materialized (
  select w.slot,m.user_id person,false managed from sessions w join public.cc_memberships m
   on m.approved and (m.expires_at is null or m.expires_at>=w.finish)
   and (w.student=m.user_id or (w.board=m.board and w.grade=m.paid_track and
    (m.weekly_plan='all' or w.topic=coalesce(m.weekly_subject,'Chemistry'))))
   where p_person is null or m.user_id=p_person
  union all select w.slot,e.person,false from sessions w join public.cc_exam_places e
   on e.cohort=w.board and w.grade=e.grade and e.expires_at>=w.finish
   where p_person is null or e.person=p_person
  union all select w.slot,m.id,true from sessions w join public.cc_managed_people m
   on not m.archived and m.kind='student' and m.boards[1]=w.board and m.grades[1]::text=w.grade and w.topic=any(m.subjects)
   where p_person is null or m.id=p_person
 ), removed as (
  delete from public.cc_student_register r using sessions w where w.slot=r.slot and w.starts>now()
   and (p_person is null or r.person=p_person) and not exists(select from entitled e where e.slot=r.slot and e.person=r.person)
 )
 insert into public.cc_student_register(slot,person,managed) select * from entitled on conflict do nothing;
end $$;

create function public.cc_update_register() returns trigger language plpgsql security definer set search_path='' as $$
declare entry jsonb:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
 if tg_table_name in ('cc_weekly_sessions','cc_lessons') then
  perform public.cc_sync_register((entry->>'id')::uuid,null);
 else
  perform public.cc_sync_register(null,coalesce(entry->>'person',entry->>'user_id',entry->>'id')::uuid);
 end if;
 return null;
end $$;
create trigger cc_book_register after insert or update of starts,minutes,board,grade,subject on public.cc_weekly_sessions
 for each row execute function public.cc_update_register();
create trigger cc_private_register after insert or update of starts,minutes,student on public.cc_lessons
 for each row execute function public.cc_update_register();
create trigger cc_enrol_register after insert or update or delete on public.cc_memberships
 for each row execute function public.cc_update_register();
create trigger cc_exam_register after insert or update of expires_at,cohort,grade or delete on public.cc_exam_places
 for each row execute function public.cc_update_register();
create trigger cc_managed_register after insert or update or delete on public.cc_managed_people
 for each row execute function public.cc_update_register();
select public.cc_sync_register(null,null);

create function public.cc_class_checkin(p_slot uuid) returns timestamptz
language plpgsql security definer set search_path='' as $$
declare recorded timestamptz;
begin
 if auth.uid() is null or not exists(
  select from public.cc_ops_classes c where c.slot=p_slot and c.cancelled_at is null
   and now()>=c.starts-interval '10 minutes' and now()<c.starts+make_interval(mins=>c.minutes)
   and (exists(select from public.cc_weekly_schedule() s where s.id=c.slot and s.meet is not null)
     or exists(select from public.cc_lesson_schedule() s where s.id=c.slot and s.eligible and s.meet is not null))
 ) then raise insufficient_privilege;end if;
 update public.cc_student_register r set checked_in=coalesce(checked_in,now())
  where r.slot=p_slot and r.person=auth.uid() and not r.managed returning checked_in into recorded;
 if recorded is null then raise insufficient_privilege;end if;
 return recorded;
end $$;

create function public.cc_may_mark(assigned uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.cc_membership_admin() or
  (assigned=auth.uid() and exists(select from public.cc_ops_teachers() t where t.id=assigned)),false)
$$;
create function public.cc_register_dates(p_day date) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('slot',c.slot,'grade',c.grade,'topic',c.topic,'board',c.board,
  'starts',c.starts,'minutes',c.minutes,'substitute',c.substitute,'total',n.total,'marked',n.marked,'checked',n.checked) order by c.starts,c.grade,c.topic),'[]')
 from public.cc_ops_classes c cross join lateral (select count(*) total,count(verdict) marked,count(checked_in) checked
 from public.cc_student_register r where r.slot=c.slot) n
 where c.cancelled_at is null and public.cc_may_mark(c.teacher) and (c.starts at time zone 'Asia/Kolkata')::date=p_day
 and c.starts>=now()-interval '90 days' and c.starts<now()+interval '8 days'
$$;

create function public.cc_register(p_slot uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.cc_ops_classes c where c.slot=p_slot and c.cancelled_at is null and public.cc_may_mark(c.teacher)
  and c.starts>=now()-interval '90 days' and c.starts<now()+interval '8 days') then raise insufficient_privilege;end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('person',r.person,'label',case when r.managed then
  coalesce(m.label,'Managed student') else coalesce(nullif(btrim(p.display_name),''),case when public.cc_membership_admin() then u.email end,'Student') end,
  'managed',r.managed,'checkin',r.checked_in,'verdict',r.verdict,'revision',r.revision) order by r.person),'[]')
 from public.cc_student_register r left join public.cc_profiles p on p.user_id=r.person and not r.managed
 left join auth.users u on u.id=r.person and not r.managed
 left join public.cc_managed_people m on m.id=r.person and r.managed where r.slot=p_slot);
end $$;

create function public.cc_mark_student(p_slot uuid,p_person uuid,p_revision uuid,p_verdict text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if p_verdict is null or p_verdict not in ('present','absent','excused') then raise invalid_parameter_value;end if;
 perform 1 from public.cc_weekly_sessions where id=p_slot for share;
 perform 1 from public.cc_lessons where id=p_slot for share;
 if not exists(select from public.cc_ops_classes c where c.slot=p_slot and c.cancelled_at is null and public.cc_may_mark(c.teacher)
   and c.starts<=now() and c.starts>=now()-interval '90 days'
   and (p_verdict<>'absent' or c.starts+make_interval(mins=>c.minutes)<=now()))
 then raise insufficient_privilege;end if;
 update public.cc_student_register set verdict=p_verdict,marked_at=now(),marked_by=auth.uid(),revision=gen_random_uuid()
 where slot=p_slot and person=p_person and revision=p_revision returning revision into v;
 if not found then raise serialization_failure;end if;
 return v;
end $$;
create function public.cc_my_operations() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or public.cc_membership_status() in ('unverified','revoked') then raise insufficient_privilege;end if;
 return jsonb_build_object(
 'events',(select coalesce(jsonb_agg(x order by x.starts desc),'[]') from (
  select c.slot,c.grade,c.topic,c.board,c.starts,c.minutes,c.cancelled_at,c.substitute,r.checked_in,r.verdict
  from public.cc_ops_classes c left join public.cc_student_register r on r.slot=c.slot and r.person=me and not r.managed
  where (r.person=me or c.teacher=me)
   and ((c.cancelled_at is not null and c.cancelled_at>=now()-interval '7 days' and c.starts>=now()-interval '1 day')
   or (c.cancelled_at is null and c.starts between now()-interval '30 days' and now()+interval '24 hours'
    and (r.person=me or c.starts+make_interval(mins=>c.minutes)>now())))
  order by c.starts desc limit 160) x),
 'terms',(select coalesce(jsonb_agg(t),'[]') from (
  select 'school' kind,m.paid_track track,m.board,m.expires_at from public.cc_memberships m where m.user_id=me and m.approved
  union all select 'exam',e.grade,e.cohort,e.expires_at from public.cc_exam_places e where e.person=me and e.expires_at is not null) t),
 'receipts',(select coalesce(jsonb_agg(x order by x.verified_at desc),'[]') from (
  select id::text,verified_at,track,board,plan,subject,amount,renewal from public.cc_studio_payments
  where member_id=me order by verified_at desc,id desc limit 50) x)
 );
end $$;

revoke all on function public.cc_unavailable(uuid,timestamptz,int) from public,anon,authenticated;
revoke all on function public.cc_ops_teachers() from public,anon,authenticated;
revoke all on function public.cc_availability(date,uuid) from public,anon,authenticated;
grant execute on function public.cc_availability(date,uuid) to authenticated;
revoke all on function public.cc_set_availability(uuid,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.cc_set_availability(uuid,timestamptz,boolean) to authenticated;
revoke all on function public.cc_commitments(uuid,date) from public,anon,authenticated;
revoke all on function public.cc_student_conflict(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.cc_guard_lesson_time() from public,anon,authenticated;
revoke all on function public.cc_sync_register(uuid,uuid) from public,anon,authenticated;
revoke all on function public.cc_update_register() from public,anon,authenticated;
revoke all on function public.cc_class_checkin(uuid) from public,anon,authenticated;
grant execute on function public.cc_class_checkin(uuid) to authenticated;
revoke all on function public.cc_may_mark(uuid) from public,anon,authenticated;
revoke all on function public.cc_register_dates(date) from public,anon,authenticated;
grant execute on function public.cc_register_dates(date) to authenticated;
revoke all on function public.cc_register(uuid) from public,anon,authenticated;
grant execute on function public.cc_register(uuid) to authenticated;
revoke all on function public.cc_mark_student(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.cc_mark_student(uuid,uuid,uuid,text) to authenticated;
revoke all on function public.cc_my_operations() from public,anon,authenticated;
grant execute on function public.cc_my_operations() to authenticated;
notify pgrst, 'reload schema';
commit;
