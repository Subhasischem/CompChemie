-- Apply once after weekday-batches.sql. No account, room or booking is created by this migration.
begin;
alter table public.cc_weekly_sessions
 add column lead_teacher uuid references auth.users on delete set null,
 add column cover_teacher uuid references auth.users on delete set null,
 add column attendance text check(attendance in ('present','absent','completed')),
 add column recorded_at timestamptz,
 add column recorded_by uuid references auth.users on delete set null,
 add column revision uuid not null default gen_random_uuid();
create index cc_batch_teacher on public.cc_weekly_sessions(coalesce(cover_teacher,lead_teacher),starts)
 where cancelled_at is null;

-- Compute every possible batch in India time, including vacancies.
create function public.cc_batch_slots(d date)
returns table(grade text,subject text,starts timestamptz)
language sql immutable set search_path='' as $$
 select g::text,s,((d+((i-1)/2)::int)::timestamp+
   make_interval(hours=>17+2*((i-1)%2)::int)) at time zone 'Asia/Kolkata'
 from generate_series(6,12) g cross join unnest(array['Mathematics','English','Physics','Bengali',
 'Chemistry','Hindi','Biology','History','Geography','Computer']) with ordinality subjects(s,i)
$$;

-- Match whole subject names in the reviewed application, never a substring.
create function public.cc_batch_choices(g text,s text,t timestamptz,mins int,skip_id uuid)
returns table(id uuid,label text) language sql stable security definer set search_path='' as $$
 select p.person,p.mail from public.cc_lesson_people(g::int,t+make_interval(mins=>mins)) p
 where p.kind='teacher' and exists(
  select from regexp_split_to_table(lower(p.description),'[,;/、，]') part
  where btrim(part)=lower(s) or (s='Mathematics' and btrim(part) in ('math','maths')))
 and not exists(select from public.cc_lessons l where l.teacher=p.person and l.cancelled_at is null
   and l.starts<t+make_interval(mins=>mins) and l.starts+make_interval(mins=>l.minutes)>t)
 and not exists(select from public.cc_weekly_sessions w where coalesce(w.cover_teacher,w.lead_teacher)=p.person
   and w.cancelled_at is null and w.id is distinct from skip_id
   and w.starts<t+make_interval(mins=>mins) and w.starts+make_interval(mins=>w.minutes)>t)
$$;

-- Private bookings and batch bookings serialize on the same membership row.
create function public.cc_check_private_batch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.cancelled_at is not null then return new;end if;
 perform 1 from public.cc_memberships where user_id=new.teacher for update;
 if exists(select from public.cc_weekly_sessions w where w.cancelled_at is null
   and coalesce(w.cover_teacher,w.lead_teacher)=new.teacher
   and w.starts<new.starts+make_interval(mins=>new.minutes)
   and w.starts+make_interval(mins=>w.minutes)>new.starts)
 then raise exception 'Teacher already has a weekly batch' using errcode='23P01';end if;
 return new;
end $$;
create trigger cc_private_batch before insert or update of teacher,starts,minutes,cancelled_at
 on public.cc_lessons for each row execute function public.cc_check_private_batch();

create function public.cc_batch_week(p_monday date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 then raise exception 'Select a Monday';end if;
 return (select jsonb_agg(jsonb_build_object(
  'grade',b.grade,'subject',b.subject,'starts',coalesce(w.starts,b.starts),'minutes',coalesce(w.minutes,120),
  'id',w.id,'version',w.revision,'teacher',w.lead_teacher,'cover',w.cover_teacher,
  'lead_label',u.email,'cover_label',v.email,'attendance',w.attendance,'meet',w.meet,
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
 left join lateral (select x.lead_teacher,x.meet from public.cc_weekly_sessions x
   where x.week_start<p_monday and x.grade=b.grade and x.subject=b.subject and x.cancelled_at is null
   order by x.week_start desc limit 1) prev on true);
end $$;

-- One transaction per reviewed set. Lock teachers in a consistent order, then
-- check each row again, including conflicts created earlier in this transaction.
create function public.cc_staff_week(p_monday date,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare r record; w public.cc_weekly_sessions%rowtype; t timestamptz; n int:=0;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if extract(isodow from p_monday) is distinct from 1 or jsonb_typeof(p_rows) is distinct from 'array'
  or jsonb_array_length(p_rows) not between 1 and 70 then raise exception 'Invalid week or selection';end if;
 perform 1 from public.cc_memberships where user_id in
  (select (value->>'teacher')::uuid from jsonb_array_elements(p_rows)) order by user_id for update;
 for r in select * from jsonb_to_recordset(p_rows) as a(grade text,subject text,teacher uuid,meet text,version uuid,substitute boolean)
  order by grade,subject loop
  select b.starts into t from public.cc_batch_slots(p_monday) b where b.grade=r.grade and b.subject=r.subject;
  if not found then raise exception 'Unknown batch';end if;
  select * into w from public.cc_weekly_sessions x where x.week_start=p_monday and x.grade=r.grade
    and x.subject=r.subject and x.cancelled_at is null for update;
  if w.revision is distinct from r.version then raise exception 'Schedule changed' using errcode='40001';end if;
  if coalesce(w.starts,t)<=clock_timestamp() then raise exception 'Class already started';end if;
  if r.substitute and (w.lead_teacher is null or r.teacher=w.lead_teacher) then raise exception 'Invalid substitute';end if;
  if not exists(select from public.cc_batch_choices(r.grade,r.subject,coalesce(w.starts,t),coalesce(w.minutes,120),w.id)
    where id=r.teacher) then raise exception 'Teacher unavailable or ineligible' using errcode='23P01';end if;
  if w.id is null then
   w.id:=public.cc_book_weekly(r.grade,r.subject,t,120,r.meet);
  elsif r.meet is distinct from w.meet then raise exception 'Cancel and rebook to change rooms';end if;
  update public.cc_weekly_sessions set lead_teacher=case when r.substitute then w.lead_teacher else r.teacher end,
   cover_teacher=case when r.substitute then r.teacher end,revision=gen_random_uuid() where id=w.id;
  n:=n+1;
 end loop;
 return n;
end $$;

create function public.cc_mark_batch(p_id uuid,p_version uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_status is null or p_status not in ('present','absent','completed') then raise exception 'Invalid attendance';end if;
 update public.cc_weekly_sessions set attendance=p_status,recorded_at=now(),recorded_by=auth.uid(),revision=gen_random_uuid()
 where id=p_id and revision=p_version and cancelled_at is null and coalesce(cover_teacher,lead_teacher) is not null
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
       or (m.paid_track='teacher' and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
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
 ((m.paid_track='teacher' and coalesce(w.cover_teacher,w.lead_teacher)=m.user_id
       and exists(select from public.cc_batch_choices(w.grade,w.subject,w.starts,w.minutes,w.id) t where t.id=m.user_id)) or (m.paid_track=w.grade and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=w.subject)))
 join public.cc_class_whatsapp c on c.user_id=m.user_id join auth.users u on u.id=m.user_id
 where w.id=p_slot and w.cancelled_at is null and w.starts>now() and m.approved
 and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end $$;

revoke execute on function public.cc_book_weekly(text,text,timestamptz,integer,text),
 public.cc_batch_slots(date),public.cc_batch_choices(text,text,timestamptz,int,uuid),public.cc_check_private_batch(),
 public.cc_batch_week(date),public.cc_staff_week(date,jsonb),public.cc_mark_batch(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.cc_batch_week(date),public.cc_staff_week(date,jsonb),public.cc_mark_batch(uuid,uuid,text) to authenticated;
commit;
