-- Run after traffic-analytics and secure-access-phase1. No changes to authentication.
begin;
create table if not exists public.cc_signup_daily (
  day date not null, browser bytea not null, event text not null,
  total integer not null, primary key(day,browser,event)
);
alter table public.cc_signup_daily enable row level security;
revoke all on public.cc_signup_daily from public,anon,authenticated;

create or replace function public.cc_signup_record(p_browser uuid,p_event text)
returns boolean language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'UTC')::date;
begin
  if p_browser is null or p_event is null or p_event not in
    ('visit','landing','booster','click','form','attempt','success','error') then return false; end if;
  delete from public.cc_signup_daily where day < d-89;
  insert into public.cc_signup_daily as t(day,browser,event,total)
    values(d,sha256(uuid_send(p_browser)),p_event,1)
    on conflict(day,browser,event) do update set total=t.total+1 where t.total<10000;
  return true;
end $$;

create or replace function public.cc_signup_report(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  first_day date := (now() at time zone 'UTC')::date-(p_days-1);
  activity jsonb;
  accounts jsonb;
begin
  if public.cc_membership_status() is distinct from 'admin' then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if p_days is null or p_days not in (1,7,30,90) then raise exception 'Invalid range'; end if;
  select jsonb_build_object(
    'visitors',count(distinct browser),
    'landing',count(distinct browser) filter(where event='landing'),
    'booster',count(distinct browser) filter(where event='booster'),
    'clicks',coalesce(sum(total) filter(where event='click'),0),
    'forms',count(distinct browser) filter(where event='form'),
    'attempts',coalesce(sum(total) filter(where event='attempt'),0),
    'errors',coalesce(sum(total) filter(where event='error'),0),
    'converted',count(distinct browser) filter(where event='success')
  ) into activity from public.cc_signup_daily where day>=first_day;

  select jsonb_build_object(
    'registered',count(*),
    'verified',count(*) filter(where u.email_confirmed_at is not null),
    'approved',count(*) filter(where u.email_confirmed_at is not null and m.approved
      and (m.expires_at is null or m.expires_at>now())
      and (u.banned_until is null or u.banned_until<=now()))
  ) into accounts from auth.users u left join public.cc_memberships m on m.user_id=u.id
    where u.created_at >= (first_day::timestamp at time zone 'UTC') and u.created_at<=now()
      and u.email is not null and not exists(select 1 from public.cc_traffic_admins a where a.user_id=u.id);
  return activity || accounts;
end $$;
revoke all on function public.cc_signup_record(uuid,text), public.cc_signup_report(integer)
  from public,anon,authenticated;
grant execute on function public.cc_signup_record(uuid,text) to anon,authenticated;
grant execute on function public.cc_signup_report(integer) to authenticated;
commit;
