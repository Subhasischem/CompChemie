-- Run once after phase31-batches.sql. A managed person is a roster entry,
-- never a Supabase Auth principal, membership, consent or payment.
begin;
create table public.cc_managed_people(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('teacher','student')),
 label text not null check(length(label) between 1 and 80 and label !~ '[[:cntrl:]]'),
 grades int[] not null check(cardinality(grades) between 1 and 7 and grades <@ array[6,7,8,9,10,11,12]
   and array_position(grades,null) is null and (kind='teacher' or cardinality(grades)=1)),
 subjects text[] not null check(cardinality(subjects) between 1 and 10 and array_position(subjects,null) is null),
 archived boolean not null default false,
 created_at timestamptz not null default now(), created_by uuid not null,
 changed_at timestamptz not null default now(), changed_by uuid not null,
 revision uuid not null default gen_random_uuid()
);
alter table public.cc_managed_people enable row level security;
revoke all on public.cc_managed_people from public,anon,authenticated;
create unique index cc_managed_unique on public.cc_managed_people(kind,lower(label),grades,subjects) where not archived;

-- Keep real account FKs and managed references disjoint, including substitutes.
alter table public.cc_weekly_sessions
 add column managed_lead uuid references public.cc_managed_people(id),
 add column managed_cover uuid references public.cc_managed_people(id),
 add check (lead_teacher is null or managed_lead is null),
 add check (cover_teacher is null or managed_cover is null);
create index cc_managed_assignment on public.cc_weekly_sessions(managed_lead,managed_cover,starts)
 where cancelled_at is null;

create function public.cc_save_managed(p_id uuid,p_revision uuid,p_kind text,p_label text,
 p_grades int[],p_subjects text[],p_archived boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.cc_managed_people%rowtype; g int[]; s text[]; person uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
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
  insert into public.cc_managed_people(kind,label,grades,subjects,created_by,changed_by)
   values(p_kind,btrim(p_label),g,s,auth.uid(),auth.uid()) returning id into person;
 else
  select * into prior from public.cc_managed_people where id=p_id for update;
  if not found or prior.revision is distinct from p_revision or prior.kind<>p_kind then
   raise exception 'Refresh the roster' using errcode='40001';end if;
  if p_kind='teacher' and exists(select from public.cc_weekly_sessions w where
   p_id in(w.managed_lead,w.managed_cover) and w.cancelled_at is null and
   w.starts+make_interval(mins=>w.minutes)>now() and
   (p_archived or not (w.grade::int=any(g) and w.subject=any(s)))) then
   raise exception 'Reassign future or active classes first' using errcode='23503';end if;
  update public.cc_managed_people set label=btrim(p_label), grades=g, subjects=s,
   archived=p_archived,changed_at=clock_timestamp(),changed_by=auth.uid(),revision=gen_random_uuid()
   where id=p_id returning id into person;
 end if;
 return person;
end $$;

create function public.cc_managed_directory(p_kind text,p_search text,p_archived boolean,
 p_grade int,p_subject text,p_offset int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or length(p_search)>80 then raise invalid_parameter_value;end if;
 return (with matches as (
  select id,kind,label,grades,subjects,archived,revision,changed_at
  from public.cc_managed_people
  where archived=p_archived and (p_kind='' or kind=p_kind)
   and (p_search='' or strpos(lower(label),lower(p_search))>0)
   and (p_grade is null or p_grade=any(grades)) and (p_subject is null or p_subject=any(subjects))
 ), page as (select * from matches order by changed_at desc,id limit 20 offset p_offset)
 select jsonb_build_object('teachers',count(*) filter(where kind='teacher'),
 'students',count(*) filter(where kind='student'),'total',count(*),
 'people',coalesce((select jsonb_agg(page order by changed_at desc,id) from page),'[]'::jsonb))
 from matches);
end $$;
revoke all on function public.cc_save_managed(uuid,uuid,text,text,int[],text[],boolean),
 public.cc_managed_directory(text,text,boolean,int,text,int) from public,anon,authenticated;
grant execute on function public.cc_save_managed(uuid,uuid,text,text,int[],text[],boolean),
 public.cc_managed_directory(text,text,boolean,int,text,int) to authenticated;

-- Maintain the existing planner API, including the verified member path.
create or replace function public.cc_batch_choices(g text,s text,t timestamptz,mins int,skip_id uuid)
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select p.person,p.mail from public.cc_lesson_people(g::int,t+make_interval(mins=>mins)) p
 where p.kind='teacher' and exists(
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
 where m.kind='teacher' and not m.archived and g::int=any(m.grades) and s=any(m.subjects)
 and not exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
  and w.id is distinct from skip_id and w.cover_teacher is null
  and coalesce(w.managed_cover,w.managed_lead)=m.id
  and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
$$;

-- Private bookings and batch bookings serialize on the same membership row.
create or replace function public.cc_check_private_batch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.cancelled_at is not null then return new;end if;
 perform 1 from public.cc_memberships where user_id=new.teacher for update;
 if exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
   and w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=new.teacher
   and w.starts<new.starts+make_interval(mins=>new.minutes)
   and w.starts+make_interval(mins=>w.minutes)>new.starts)
 then raise exception 'Teacher already has a weekly batch' using errcode='23P01';end if;
 return new;
end $$;
create or replace function public.cc_batch_week(p_monday date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 then raise exception 'Select a Monday';end if;
 return (select jsonb_agg(jsonb_build_object(
  'grade',b.grade,'subject',b.subject,'starts',coalesce(w.starts,b.starts),'minutes',coalesce(w.minutes,120),
  'id',w.id,'version',w.revision,'teacher',coalesce(w.managed_lead,w.lead_teacher),'cover',coalesce(w.managed_cover,w.cover_teacher),
  'lead_label',coalesce(u.email,ml.label||' · Managed · '||left(ml.id::text,6)),
  'cover_label',coalesce(v.email,mc.label||' · Managed · '||left(mc.id::text,6)),
  'managed_count',(select count(*) from public.cc_managed_people m where not m.archived
    and m.kind='student' and b.grade::int=any(m.grades) and b.subject=any(m.subjects)),'attendance',w.attendance,'meet',w.meet,
  'prior_teacher',prev.lead_teacher,'prior_meet',prev.meet,
  'cancelled',w.id is null and exists(select from public.cc_weekly_sessions x
    where x.grade=b.grade and x.subject=b.subject and x.week_start=p_monday and x.cancelled_at is not null),
  'choices',coalesce((select jsonb_agg(to_jsonb(c) order by c.label,c.id)
   from public.cc_batch_choices(b.grade,b.subject,coalesce(w.starts,b.starts),coalesce(w.minutes,120),w.id) c),'[]'::jsonb)
 ) order by b.grade::int,b.starts)
 from public.cc_batch_slots(p_monday) b
 left join public.cc_weekly_sessions w on w.week_start=p_monday and w.grade=b.grade
  and w.subject=b.subject and w.cancelled_at is null
 left join auth.users u on u.id=w.lead_teacher left join auth.users v on v.id=w.cover_teacher
 left join public.cc_managed_people ml on ml.id=w.managed_lead
 left join public.cc_managed_people mc on mc.id=w.managed_cover
 left join lateral (select coalesce(x.managed_lead,x.lead_teacher) as lead_teacher,x.meet from public.cc_weekly_sessions x
   where x.week_start<p_monday and x.grade=b.grade and x.subject=b.subject and x.cancelled_at is null
   order by x.week_start desc limit 1) prev on true);
end $$;

-- One transaction per reviewed set. Lock teachers in a consistent order, then
-- check each row again, including conflicts created earlier in this transaction.
create or replace function public.cc_staff_week(p_monday date,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; w public.cc_weekly_sessions%rowtype; t timestamptz; n int:=0; managed boolean;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 or jsonb_typeof(p_rows) is distinct from 'array'
  or jsonb_array_length(p_rows) not between 1 and 70 then raise exception 'Invalid week or selection';end if;
 perform 1 from public.cc_memberships where user_id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by user_id for update;
 perform 1 from public.cc_managed_people where id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by id for update;
 for r in select * from jsonb_to_recordset(p_rows) as a(grade text,subject text,teacher uuid,meet text,version uuid,substitute boolean)
  order by grade,subject loop
  select b.starts into t from public.cc_batch_slots(p_monday) b where b.grade=r.grade and b.subject=r.subject;
  if not found then raise exception 'Unknown batch';end if;
  select * into w from public.cc_weekly_sessions x where x.week_start=p_monday and x.grade=r.grade
    and x.subject=r.subject and x.cancelled_at is null for update;
  if w.revision is distinct from r.version then raise exception 'Schedule changed' using errcode='40001';end if;
  if coalesce(w.starts,t)<=clock_timestamp() then raise exception 'Class already started';end if;
  managed:=exists(select from public.cc_managed_people m where m.id=r.teacher);
  if r.substitute and (coalesce(w.managed_lead,w.lead_teacher) is null or r.teacher=coalesce(w.managed_lead,w.lead_teacher)) then raise exception 'Invalid substitute';end if;
  if not exists(select from public.cc_batch_choices(r.grade,r.subject,coalesce(w.starts,t),coalesce(w.minutes,120),w.id)
    where id=r.teacher) then raise exception 'Teacher unavailable or ineligible' using errcode='23P01';end if;
  if w.id is null then
   w.id:=public.cc_book_weekly(r.grade,r.subject,t,120,r.meet);
  elsif r.meet is distinct from w.meet then raise exception 'Cancel and rebook to change rooms';end if;
  update public.cc_weekly_sessions set lead_teacher=case when r.substitute then w.lead_teacher when not managed then r.teacher end,
   managed_lead=case when r.substitute then w.managed_lead when managed then r.teacher end,
   cover_teacher=case when r.substitute and not managed then r.teacher end,
   managed_cover=case when r.substitute and managed then r.teacher end,revision=gen_random_uuid() where id=w.id;
  n:=n+1;
 end loop;
 return n;
end $$;

create or replace function public.cc_mark_batch(p_id uuid,p_version uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_status is null or p_status not in ('present','absent','completed') then raise exception 'Invalid attendance';end if;
 update public.cc_weekly_sessions set attendance=p_status,recorded_at=now(),recorded_by=auth.uid(),revision=gen_random_uuid()
 where id=p_id and revision=p_version and cancelled_at is null and coalesce(cover_teacher,managed_cover,lead_teacher,managed_lead) is not null
  and starts<=now() and (p_status<>'completed' or starts+make_interval(mins=>minutes)<=now());
 if not found then raise exception 'Check class time and refresh' using errcode='40001';end if;
end $$;

-- Existing student coverage stays intact. Only the effective teacher can
-- view the room. WhatsApp invitations still require explicit opt-in.
create or replace function public.cc_weekly_schedule()
returns table(id uuid,grade text,topic text,starts timestamptz,minutes integer,meet text)
language sql stable security definer set search_path='' as $$
 select w.id,w.grade,w.subject,w.starts,w.minutes,w.meet from public.cc_weekly_sessions w
 where w.cancelled_at is null and w.starts+make_interval(mins=>w.minutes)>now()
 and (public.cc_membership_admin() or (public.cc_membership_status()='active' and exists(
  select from public.cc_memberships m where m.user_id=auth.uid()
    and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
    and ((m.paid_track=w.grade and (m.weekly_plan='all' or
       (m.weekly_plan is distinct from 'all' and coalesce(m.weekly_subject,'Chemistry')=w.subject)))
       or (m.paid_track='teacher' and w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
       and exists(select from public.cc_batch_choices(w.grade,w.subject,w.starts,w.minutes,w.id) t where t.id=m.user_id)))
  ))) order by w.starts
$$;

create or replace function public.cc_weekly_recipients(p_slot uuid)
returns table(user_id uuid,email text,digits text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select m.user_id,u.email::text,c.digits
 from public.cc_weekly_sessions w join public.cc_memberships m on
 ((m.paid_track='teacher' and w.managed_cover is null and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
       and exists(select from public.cc_batch_choices(w.grade,w.subject,w.starts,w.minutes,w.id) t where t.id=m.user_id)) or (m.paid_track=w.grade and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=w.subject)))
 join public.cc_class_whatsapp c on c.user_id=m.user_id join auth.users u on u.id=m.user_id
 where w.id=p_slot and w.cancelled_at is null and w.starts>now() and m.approved
 and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end $$;

commit;
