-- Phase 3.2, after managed-enrolment.sql. No admission opens on installation.
begin;
create table public.cc_admission_rules(
 grade text not null, subject text not null, primary key(grade,subject),
 mode text not null check(mode in ('closed','soon','open')),
 capacity int check(capacity between 1 and 1000),
 check(mode<>'open' or capacity is not null),
 changed_by uuid not null, changed_at timestamptz not null default now(),
 revision uuid not null default gen_random_uuid()
);
create table public.cc_seat_holds(
 person uuid primary key references auth.users(id) on delete cascade,
 grade text not null, subject text, expires_at timestamptz not null
);
create index cc_holds_by_grade on public.cc_seat_holds(grade,expires_at);
create table public.cc_admission_requests(
 id uuid primary key default gen_random_uuid(),
 person uuid not null references auth.users(id) on delete cascade,
 grade text not null, subject text, plan text not null check(plan in ('month','year','all')),
 requested_at timestamptz not null default now()
);
create unique index cc_wait_unique on public.cc_admission_requests(person,grade,coalesce(subject,''));
alter table public.cc_admission_rules enable row level security;
alter table public.cc_seat_holds enable row level security;
alter table public.cc_admission_requests enable row level security;
revoke all on public.cc_admission_rules,public.cc_seat_holds,public.cc_admission_requests from public,anon,authenticated;

-- Internal. One row per subject. A continuing member or current hold never
-- consumes a second seat. Count active managed pupils even without an Auth ID.
create function public.cc_admission_rows(g text,who uuid)
returns table(subject text,state text,starts timestamptz,mode text,capacity int,enrolled int,held int,reason text,revision uuid)
language sql stable security definer set search_path='' set jit=off rows 10 as $$
 with materials as (select g=any(public.cc_study_classes()) as ready),
 seats as materialized (
 select c.subject,coalesce(r.mode,'closed') as mode,r.capacity,r.revision,materials.ready,
  (select min(w.starts) from public.cc_weekly_sessions w
   where w.grade=g and w.subject=c.subject and w.cancelled_at is null and w.minutes=120
   and w.starts>now() and w.starts<=now()+interval '7 days'
   and w.meet ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'
   and exists(select from public.cc_batch_choices(g,c.subject,w.starts,w.minutes,w.id) t
    where t.id=coalesce(w.managed_cover,w.cover_teacher,w.managed_lead,w.lead_teacher))) as next_start,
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
      when a.mode='soon' then 'Waiting list only' when a.next_start is null then 'Needs a staffed class within seven days'
      when a.occupied+a.pending>=a.capacity then 'No seats left' else 'Ready' end,a.revision
 from seats a
$$;

create function public.cc_admissions(p_grade text,p_person uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.cc_membership_admin() is true; who uuid:=coalesce(p_person,auth.uid()); result jsonb;
begin
 if p_person is not null and not admin then raise insufficient_privilege;end if;
 if p_grade is null or p_grade !~ '^([6-9]|1[012])$' then raise invalid_parameter_value;end if;
 select jsonb_agg(case when admin then to_jsonb(a) else
   jsonb_build_object('subject',a.subject,'state',a.state,'starts',case when a.state='available' then a.starts end)
   end order by a.subject) into result from public.cc_admission_rows(p_grade,who) a;
 return jsonb_build_object('rows',result,'grade',p_grade,'hold',
  (select jsonb_build_object('subject',coalesce(h.subject,'*'),'expires',h.expires_at) from public.cc_seat_holds h
   where h.person=auth.uid() and h.grade=p_grade and h.expires_at>now()),'waiting',
  coalesce((select jsonb_agg(coalesce(w.subject,'*')) from public.cc_admission_requests w
    where w.person=auth.uid() and w.grade=p_grade),'[]'::jsonb));
end $$;

-- One transaction lock for small, infrequent allocation writes across all
-- subjects, so a bundle cannot race a single-subject booking or a limit change.
create function public.cc_set_admissions(p_grade text,p_changes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r record; prior uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 10
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(21069,32);
 for r in select * from jsonb_to_recordset(p_changes) a(subject text,mode text,capacity int,revision uuid,verified boolean) loop
  if not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and c.subject=r.subject)
   or (r.mode='open' and r.verified is not true) then raise invalid_parameter_value;end if;
  select x.revision into prior from public.cc_admission_rules x where x.grade=p_grade and x.subject=r.subject;
  if prior is distinct from r.revision then raise serialization_failure;end if;
  insert into public.cc_admission_rules(grade,subject,mode,capacity,changed_by)
   values(p_grade,r.subject,r.mode,r.capacity,auth.uid())
   on conflict(grade,subject) do update set mode=excluded.mode,capacity=excluded.capacity,
    changed_by=auth.uid(),changed_at=now(),revision=gen_random_uuid();
 end loop;
end $$;

create function public.cc_plan_readiness(g text,s text,who uuid)
returns text language sql stable security definer set search_path='' as $$
 select case when count(*)<>case when s is null then 10 else 1 end or bool_or(a.state='unavailable') then 'unavailable'
  when bool_or(a.state='full') then 'full' when bool_or(a.state='soon') then 'soon' else 'available' end
 from public.cc_admission_rows(g,who) a where s is null or a.subject=s
$$;

create function public.cc_admission_action(p_grade text,p_plan text,p_subject text,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare person_id uuid:=auth.uid(); prior public.cc_memberships%rowtype; ready text; until_time timestamptz;
begin
 if person_id is null or public.cc_membership_status() not in ('pending','expired','active','unassigned')
  or not exists(select from public.cc_student_accounts where user_id=person_id)
  or exists(select from public.cc_teacher_accounts where user_id=person_id)
 then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('all','month','year') or (p_plan='all')<>(p_subject is null)
  or not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and (p_subject is null or c.subject=p_subject))
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(21069,32);
 if p_action='leave' then
  delete from public.cc_admission_requests where person=person_id and grade=p_grade and subject is not distinct from p_subject;
  return jsonb_build_object('result','left');
 end if;
 ready:=public.cc_plan_readiness(p_grade,p_subject,person_id);
 if p_action='join' and ready in ('soon','full') then
  insert into public.cc_admission_requests(person,grade,subject,plan) values(person_id,p_grade,p_subject,p_plan)
   on conflict do nothing;
  return jsonb_build_object('result','joined');
 end if;
 if p_action='reserve' and ready='available' then
  select * into prior from public.cc_memberships where user_id=person_id;
  if prior.approved and (prior.expires_at is null or prior.expires_at>now()) and
    (prior.expires_at is null or prior.paid_track is distinct from p_grade or
     coalesce(prior.weekly_plan='all',false)<>(p_plan='all') or
     (p_plan<>'all' and coalesce(prior.weekly_subject,'Chemistry')<>p_subject))
  then raise exception 'Renew the same coverage' using errcode='22023';end if;
  delete from public.cc_seat_holds where expires_at<=now();
  until_time:=now()+interval '15 minutes';
  insert into public.cc_seat_holds(person,grade,subject,expires_at) values(person_id,p_grade,p_subject,until_time)
   on conflict(person) do update set grade=excluded.grade,subject=excluded.subject,expires_at=excluded.expires_at;
  return jsonb_build_object('result','reserved','expires',until_time);
 end if;
 raise exception 'Availability changed' using errcode='P3201';
end $$;

create function public.cc_admission_queue(p_grade text,p_offset int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 then raise invalid_parameter_value;end if;
 return (with queue as (
  select w.id,w.plan,w.subject,w.requested_at,u.email from public.cc_admission_requests w
  join auth.users u on u.id=w.person where w.grade=p_grade
 ),page as (select * from queue order by requested_at,id limit 20 offset p_offset)
 select jsonb_build_object('total',(select count(*) from queue),'people',
  coalesce((select jsonb_agg(page order by requested_at,id) from page),'[]'::jsonb)));
end $$;
create function public.cc_close_request(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 delete from public.cc_admission_requests where id=p_id;
end $$;

-- Managed pupils can be enrolled without signing up or paying. Count them
-- against configured open seats and preserve already allocated places.
create function public.cc_managed_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.kind='student' and not new.archived then
  perform pg_advisory_xact_lock(21069,32);
  for a in select * from public.cc_admission_rows(new.grades[1]::text,null) r
   where r.subject=any(new.subjects) and r.mode='open' and r.enrolled+r.held>=r.capacity loop
   if tg_op='INSERT' or old.archived or old.grades<>new.grades or not a.subject=any(old.subjects)
    then raise exception 'No remaining seats' using errcode='P3201';end if;
  end loop;
 end if;
 return new;
end $$;
create trigger cc_managed_capacity before insert or update on public.cc_managed_people
 for each row execute function public.cc_managed_capacity();

create or replace function public.cc_confirm_student_plan(p_user uuid,p_track text,p_plan text,p_subject text,p_expected_expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('month','year','all','keep')
  or (p_track=any(public.cc_study_classes())) is not true then raise exception 'Invalid class or plan';end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Membership changed. Refresh first.';end if;
 -- Approval remains authoritative even after a hold expires. Lock the
 -- scheduled sessions against cancellation for the duration of this write.
 if p_plan<>'keep' or prior.paid_track is distinct from p_track then
  perform pg_advisory_xact_lock(21069,32);
  perform 1 from public.cc_weekly_sessions w where w.grade=p_track and w.cancelled_at is null
   and w.starts>now() and w.starts<=now()+interval '7 days' order by w.id for share;
  if public.cc_plan_readiness(p_track,case when p_plan='keep' then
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
 delete from public.cc_admission_requests where person=p_user and grade=p_track
  and (p_plan='all' or subject=p_subject);
 update public.cc_memberships set weekly_plan=p_plan,weekly_subject=p_subject where user_id=p_user;
end $$;

revoke all on function public.cc_admission_rows(text,uuid),public.cc_plan_readiness(text,text,uuid),
 public.cc_managed_capacity(),public.cc_admissions(text,uuid),public.cc_set_admissions(text,jsonb),
 public.cc_admission_action(text,text,text,text),public.cc_admission_queue(text,int),
 public.cc_close_request(uuid) from public,anon,authenticated;
grant execute on function public.cc_admissions(text,uuid) to anon,authenticated;
grant execute on function public.cc_set_admissions(text,jsonb),public.cc_admission_action(text,text,text,text),
 public.cc_admission_queue(text,int),public.cc_close_request(uuid) to authenticated;
commit;
