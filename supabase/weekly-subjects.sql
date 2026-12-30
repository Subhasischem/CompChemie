-- Apply once after teacher-portals.sql and annual-membership.sql. Keep class content
-- rights in paid_track. Only the weekly online class entitlement changes here.
begin;
alter table public.cc_memberships
 add column weekly_plan text check (weekly_plan in ('month','year','all')),
 add column weekly_subject text,
 add constraint cc_weekly_choice check (
  (weekly_plan is null and weekly_subject is null) or
  (weekly_plan is not null and ((weekly_plan='all' and weekly_subject is null)
    or (weekly_plan in ('month','year') and weekly_subject is not null))));
-- Unmigrated subscriptions keep their existing weekly Chemistry class.
create function public.cc_subject_catalog()
returns table(grade text,subject text) language sql immutable set search_path='' as $$
 select g::text,s from generate_series(6,12) g
 cross join unnest(array['English', 'Bengali', 'Physics', 'Chemistry', 'Biology', 'Hindi', 'History', 'Geography', 'Computer']::text[]) s
 order by g,s
$$;
create function public.cc_subject_plans(p_users uuid[])
returns table(user_id uuid,grade text,plan text,subject text)
language sql stable security definer set search_path='' as $$
 select m.user_id,m.paid_track,coalesce(m.weekly_plan,'legacy'),
   case when m.weekly_plan is null then 'Chemistry' else m.weekly_subject end
 from public.cc_memberships m where m.paid_track ~ '^([6-9]|1[012])$'
 and m.approved and (m.expires_at is null or m.expires_at>now())
 and m.user_id=any(p_users)
 and (public.cc_membership_admin() or (m.user_id=auth.uid() and public.cc_membership_status()='active'))
$$;

create function public.cc_confirm_student_plan(p_user uuid,p_track text,p_plan text,p_subject text,p_expected_expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('month','year','all','keep')
  or (p_track=any(public.cc_study_classes())) is not true then raise exception 'Invalid class or plan';end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Membership changed. Refresh first.';end if;
 if p_plan='keep' then
  if prior.paid_track='teacher' or prior.paid_track is null then raise insufficient_privilege;end if;
  if prior.weekly_plan='all' then
   if (select count(*) from public.cc_subject_catalog() where grade=p_track)<>9 then raise exception 'Bundle unavailable';end if;
  elsif not exists(select from public.cc_subject_catalog() where grade=p_track and subject=coalesce(prior.weekly_subject,'Chemistry')) then raise exception 'Subject unavailable';end if;
  perform public.cc_confirm_payment(p_user,p_track,true);return;
 end if;
 if p_plan='all' then
  if p_subject is not null or (select count(*) from public.cc_subject_catalog() where grade=p_track)<>9 then raise exception 'Bundle unavailable';end if;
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
 update public.cc_memberships set weekly_plan=p_plan,weekly_subject=p_subject where user_id=p_user;
end $$;

-- One shared session per class, subject and Monday–Sunday week in India.
create table public.cc_weekly_sessions(
 id uuid primary key default gen_random_uuid(),
 grade text not null check(grade ~ '^([6-9]|1[012])$'), subject text not null,
 starts timestamptz not null, minutes integer not null check(minutes between 5 and 240),
 meet text not null check(meet ~ '^https://meet[.]google[.]com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'),
 week_start date generated always as (date_trunc('week',starts at time zone 'Asia/Kolkata')::date) stored,
 cancelled_at timestamptz
);
alter table public.cc_weekly_sessions enable row level security;
revoke all on public.cc_weekly_sessions from public,anon,authenticated;
create unique index cc_one_weekly_session on public.cc_weekly_sessions(grade,subject,week_start) where cancelled_at is null;
create function public.cc_book_weekly(p_class text,p_subject text,p_starts timestamptz,p_minutes integer,p_meet text)
returns uuid language plpgsql security definer set search_path='' as $$
declare slot uuid;
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_starts<=now() or not isfinite(p_starts) or not exists(select from public.cc_subject_catalog() where grade=p_class and subject=p_subject)
 then raise exception 'Choose a listed class, subject and future time';end if;
 -- A bundle member must be able to attend every subject in the same grade.
 perform pg_advisory_xact_lock(21067,p_class::integer);
 if exists(select from public.cc_weekly_sessions w where w.grade=p_class and w.cancelled_at is null
  and w.starts<p_starts+make_interval(mins=>p_minutes) and p_starts<w.starts+make_interval(mins=>w.minutes))
 then raise exception 'Another subject is already scheduled at this time' using errcode='23P01';end if;
 insert into public.cc_weekly_sessions(grade,subject,starts,minutes,meet)
 values(p_class,p_subject,p_starts,p_minutes,p_meet) returning id into slot;
 return slot;
end $$;
create function public.cc_cancel_weekly(p_slot uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 update public.cc_weekly_sessions set cancelled_at=now() where id=p_slot and cancelled_at is null and starts>now();
 if not found then raise exception 'Session already started or cancelled';end if;
end $$;

create function public.cc_weekly_schedule()
returns table(id uuid,grade text,topic text,starts timestamptz,minutes integer,meet text)
language sql stable security definer set search_path='' as $$
 select w.id,w.grade,w.subject,w.starts,w.minutes,w.meet from public.cc_weekly_sessions w
 where w.cancelled_at is null and w.starts+make_interval(mins=>w.minutes)>now()
 and (public.cc_membership_admin() or (public.cc_membership_status()='active' and exists(
  select from public.cc_memberships m where m.user_id=auth.uid()
    and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
    and ((m.paid_track=w.grade and (m.weekly_plan='all' or
       (m.weekly_plan is distinct from 'all' and coalesce(m.weekly_subject,'Chemistry')=w.subject)))
       or (m.paid_track='teacher' and exists(select from public.cc_class_whatsapp c where c.user_id=m.user_id)))
  ))) order by w.starts
$$;

create function public.cc_weekly_recipients(p_slot uuid)
returns table(user_id uuid,email text,digits text)
language plpgsql stable security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select m.user_id,u.email::text,c.digits
 from public.cc_weekly_sessions w join public.cc_memberships m on
 (m.paid_track='teacher' or (m.paid_track=w.grade and (m.weekly_plan='all' or coalesce(m.weekly_subject,'Chemistry')=w.subject)))
 join public.cc_class_whatsapp c on c.user_id=m.user_id join auth.users u on u.id=m.user_id
 where w.id=p_slot and w.cancelled_at is null and w.starts>now() and m.approved
 and (m.expires_at is null or m.expires_at>=w.starts+make_interval(mins=>w.minutes))
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end $$;

-- Retire older grade-only approval and invitation entry points for API clients.
revoke execute on function public.cc_confirm_payment(uuid,text,boolean),public.cc_confirm_annual(uuid,text),public.cc_class_recipients(text) from public,anon,authenticated;
revoke all on function public.cc_subject_catalog(),public.cc_subject_plans(uuid[]),public.cc_confirm_student_plan(uuid,text,text,text,timestamptz),public.cc_book_weekly(text,text,timestamptz,integer,text),public.cc_cancel_weekly(uuid),public.cc_weekly_schedule(),public.cc_weekly_recipients(uuid) from public,anon,authenticated;
grant execute on function public.cc_subject_catalog() to anon,authenticated;
grant execute on function public.cc_subject_plans(uuid[]),public.cc_confirm_student_plan(uuid,text,text,text,timestamptz),public.cc_book_weekly(text,text,timestamptz,integer,text),public.cc_cancel_weekly(uuid),public.cc_weekly_schedule(),public.cc_weekly_recipients(uuid) to authenticated;
commit;
