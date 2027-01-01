-- Apply after shared-exams.sql. Only new purchases and renewals change.
-- The price-specific request code rejects stale checkout and approval pages.
-- Keep the stored 'month' code for reporting and existing memberships.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(21069,32);

-- Enforce new amounts on writes without rewriting historical receipts.
alter table public.cc_studio_payments drop constraint cc_payment_plan_amount,
 add constraint cc_payment_plan_amount check(
 (plan='month' and amount=299)
 or (plan in ('teacher','all') and amount=999)
 or (plan in ('neet','jee') and amount=1499 and track in ('11','12') and board is null and subject is null)) not valid;
do $$
begin
 if not exists(select from public.cc_studio_payments where plan='year' or (plan='month' and amount=99)) then
  alter table public.cc_studio_payments validate constraint cc_payment_plan_amount;
 end if;
end $$;

create or replace function public.cc_admission_action(p_board text,p_grade text,p_plan text,p_subject text,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare person_id uuid:=auth.uid(); prior public.cc_memberships%rowtype; ready text; until_time timestamptz;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if person_id is null or public.cc_membership_status() not in ('pending','expired','active','unassigned')
  or not exists(select from public.cc_student_accounts where user_id=person_id)
  or exists(select from public.cc_teacher_accounts where user_id=person_id)
 then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('all','month_299') or (p_plan='all')<>(p_subject is null)
  or not exists(select from public.cc_subject_catalog() c where c.grade=p_grade and (p_subject is null or c.subject=p_subject))
 then raise invalid_parameter_value;end if;
 if p_plan='month_299' then p_plan:='month';end if;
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

create or replace function public.cc_confirm_student_plan(p_board text,p_user uuid,p_track text,p_plan text,p_subject text,p_expected_expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if p_board is null or p_board not in ('wb','cb','ic') then raise invalid_parameter_value;end if;
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 if p_plan is null or p_plan not in ('month_299','all','keep')
  or (p_track=any(public.cc_study_classes())) is not true then raise exception 'Invalid class or plan';end if;
 if p_plan='month_299' then p_plan:='month';end if;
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
 perform public.cc_confirm_payment(p_user,p_track,false);
 delete from public.cc_seat_holds where person=p_user;
 delete from public.cc_admission_requests where person=p_user and board=p_board and grade=p_track
  and (p_plan='all' or subject=p_subject);
 update public.cc_memberships set board=p_board,weekly_plan=p_plan,weekly_subject=p_subject where user_id=p_user;
end $$;

create or replace function public.cc_studio_confirm(p_board text,p_user uuid,p_track text,p_plan text,p_subject text,
 p_expected_expiry timestamptz,p_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare
 prior public.cc_memberships%rowtype;
 ref text:=upper(regexp_replace(p_reference,'[[:space:]]','','g'));
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if ref is null or ref !~ '^[A-Z0-9-]{6,64}$' or p_plan is null or
    p_plan not in ('month_299','all','teacher') then raise exception 'Invalid reference or plan'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.expires_at is distinct from p_expected_expiry then raise exception 'Refresh membership'; end if;
 if p_plan='teacher' then
  if p_board is not null or p_track is distinct from 'teacher' or p_subject is not null then raise exception 'Invalid teacher plan'; end if;
  perform public.cc_confirm_teacher(p_user,true);
 else
  perform public.cc_confirm_student_plan(p_board,p_user,p_track,p_plan,p_subject,p_expected_expiry);
 end if;
 if p_plan='month_299' then p_plan:='month';end if;
 insert into public.cc_studio_payments(board,member_id,verified_by,reference_digest,track,plan,subject,amount,renewal)
 values(p_board,p_user,auth.uid(),sha256(convert_to(ref,'UTF8')),p_track,p_plan,p_subject,
        case when p_plan='month' then 299 else 999 end,
        coalesce(prior.approved and prior.expires_at>now(),false));
end $$;

commit;
