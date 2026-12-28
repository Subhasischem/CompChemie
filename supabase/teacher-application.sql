begin;
create table public.cc_teacher_applications(
 user_id uuid primary key references auth.users(id) on delete cascade,
 expertise text not null check(length(expertise) between 2 and 120 and expertise ~ '[^[:space:][:punct:][:digit:]]'),
 boards text not null check(length(boards) between 2 and 160 and boards ~ '[^[:space:][:punct:][:digit:]]'),
 grades integer[] not null check(cardinality(grades) between 1 and 7 and grades <@ array[6,7,8,9,10,11,12] and array_position(grades,null) is null),
 devices text[] not null check(cardinality(devices) between 1 and 4 and devices <@ array['Tablet','Laptop','Desktop','Smartphone'] and array_position(devices,null) is null),
 calling text not null check(calling ~ '^[1-9][0-9]{7,14}$' and (calling !~ '^91' or calling ~ '^91[6-9][0-9]{9}$')),
 whatsapp text not null check(whatsapp ~ '^[1-9][0-9]{7,14}$' and (whatsapp !~ '^91' or whatsapp ~ '^91[6-9][0-9]{9}$')),
 submitted_at timestamptz not null default clock_timestamp(),
 reviewed_at timestamptz
);
alter table public.cc_teacher_applications enable row level security;
revoke all on public.cc_teacher_applications from public,anon,authenticated;

create function public.cc_teacher_apply(p_expertise text,p_boards text,p_grades integer[],p_devices text[],p_calling text,p_whatsapp text,p_ready boolean)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null or public.cc_membership_status() not in ('pending','expired','active','unassigned') or p_ready is not true then raise insufficient_privilege;end if;
 insert into public.cc_teacher_applications(user_id,expertise,boards,grades,devices,calling,whatsapp)
 values(auth.uid(),btrim(p_expertise),btrim(p_boards),p_grades,p_devices,p_calling,p_whatsapp)
 on conflict(user_id) do update set expertise=excluded.expertise,boards=excluded.boards,
 grades=excluded.grades,devices=excluded.devices,calling=excluded.calling,whatsapp=excluded.whatsapp,
 submitted_at=clock_timestamp(),reviewed_at=null;
end $fn$;

create function public.cc_teacher_application(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true and
 (auth.uid() is null or auth.uid() is distinct from p_user or public.cc_membership_status() in ('unverified','revoked')) then raise insufficient_privilege;end if;
 return (select to_jsonb(a)-'user_id' from public.cc_teacher_applications a where a.user_id=p_user);
end $fn$;

create function public.cc_teacher_applicants(p_ids uuid[]) returns setof uuid
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 return query select user_id from public.cc_teacher_applications where user_id=any(p_ids);
end $fn$;

create function public.cc_review_teacher(p_user uuid,p_submitted timestamptz) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 update public.cc_teacher_applications set reviewed_at=clock_timestamp()
 where user_id=p_user and submitted_at=p_submitted;
 if not found then raise exception 'Reload application';end if;
end $fn$;
revoke all on function public.cc_teacher_apply(text,text,integer[],text[],text,text,boolean),public.cc_teacher_application(uuid),public.cc_teacher_applicants(uuid[]),public.cc_review_teacher(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.cc_teacher_apply(text,text,integer[],text[],text,text,boolean),public.cc_teacher_application(uuid),public.cc_teacher_applicants(uuid[]),public.cc_review_teacher(uuid,timestamptz) to authenticated;

create or replace function public.cc_confirm_teacher(p_user uuid,p_teacher_verified boolean)
returns void language plpgsql security definer set search_path='' as $fn$
declare prior public.cc_memberships%rowtype;
 starts timestamptz:=now();
begin
 if public.cc_membership_admin() is not true or p_teacher_verified is not true then
  raise insufficient_privilege;
 end if;
 perform 1 from auth.users where id=p_user for update;
 perform 1 from public.cc_teacher_applications where user_id=p_user and reviewed_at is not null for update;
 if not found then raise exception 'Reviewed application required';end if;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.approved and (prior.expires_at is null or prior.expires_at>now()) then
  if prior.paid_track is distinct from 'teacher' or prior.expires_at is null then
   raise exception 'Resolve existing active membership first';
  end if;
  starts:=prior.expires_at;
 end if;
 perform public.cc_membership_set(p_user,true,365);
 update public.cc_memberships set paid_track='teacher',
  expires_at=((starts at time zone 'Asia/Kolkata')+interval '1 year') at time zone 'Asia/Kolkata'
 where user_id=p_user;
end
$fn$;
commit;
