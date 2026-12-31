-- Apply after weekly-subjects.sql. Replace both functions atomically so a
-- ten-subject catalogue cannot coexist with the nine-subject approval guard.
-- Existing 'all' memberships already cover every scheduled subject for their grade.
begin;
create or replace function public.cc_subject_catalog()
returns table(grade text,subject text) language sql immutable set search_path='' as $$
 select g::text,s from generate_series(6,12) g
 cross join unnest(array['English', 'Bengali', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Hindi', 'History', 'Geography', 'Computer']::text[]) s
 order by g,s
$$;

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
 update public.cc_memberships set weekly_plan=p_plan,weekly_subject=p_subject where user_id=p_user;
end $$;

commit;
