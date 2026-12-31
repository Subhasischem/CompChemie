-- After admissions.sql. Keep explicit pauses, waiting lists and smaller limits.
begin;
select pg_advisory_xact_lock(21069,32);
alter table public.cc_admission_rules alter column capacity set default 30;
update public.cc_admission_rules set capacity=30, revision=gen_random_uuid(), changed_at=now()
 where capacity is null or capacity>30;
alter table public.cc_admission_rules
 alter column capacity set not null,
 add constraint cc_admission_batch_max_30 check(capacity between 1 and 30);

-- Unconfigured batches open automatically when all readiness checks pass.
-- Existing paid students and active reservations continue to reuse their seat.
create or replace function public.cc_admission_rows(g text,who uuid)
returns table(subject text,state text,starts timestamptz,mode text,capacity int,enrolled int,held int,reason text,revision uuid)
language sql stable security definer set search_path='' set jit=off rows 10 as $$
 with materials as (select g=any(public.cc_study_classes()) as ready),
 seats as materialized (
 select c.subject,coalesce(r.mode,'open') as mode,coalesce(r.capacity,30) as capacity,r.revision,materials.ready,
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

create or replace function public.cc_set_admissions(p_grade text,p_changes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r record; prior uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 10
 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(21069,32);
 for r in select * from jsonb_to_recordset(p_changes) a(subject text,mode text,capacity int,revision uuid) loop
  if not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and c.subject=r.subject)
   or (r.capacity is not null and r.capacity not between 1 and 30) then raise invalid_parameter_value;end if;
  select x.revision into prior from public.cc_admission_rules x where x.grade=p_grade and x.subject=r.subject;
  if prior is distinct from r.revision then raise serialization_failure;end if;
  insert into public.cc_admission_rules(grade,subject,mode,capacity,changed_by)
   values(p_grade,r.subject,r.mode,coalesce(r.capacity,30),auth.uid())
   on conflict(grade,subject) do update set mode=excluded.mode,capacity=excluded.capacity,
    changed_by=auth.uid(),changed_at=now(),revision=gen_random_uuid();
 end loop;
end $$;

-- Also enforce the limit for managed students when public sales are paused.
create or replace function public.cc_managed_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
declare a record;
begin
 if new.kind='student' and not new.archived then
  perform pg_advisory_xact_lock(21069,32);
  for a in select * from public.cc_admission_rows(new.grades[1]::text,null) r
   where r.subject=any(new.subjects) and r.enrolled+r.held>=r.capacity loop
   if tg_op='INSERT' or old.archived or old.grades<>new.grades or not a.subject=any(old.subjects)
    then raise exception 'No remaining seats' using errcode='P3201';end if;
  end loop;
 end if;
 return new;
end $$;
commit;
