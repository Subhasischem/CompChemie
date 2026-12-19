-- Additive upgrade after traffic-analytics.sql. No visitor-level rows.
begin;
create table if not exists public.cc_reach_daily (
  day date not null,
  metric text not null check (metric in ('first_month','return_day','pending','converted')),
  source text not null check (source in ('facebook','instagram','whatsapp','telegram','youtube','other','none')),
  total bigint not null check (total between 1 and 1000000),
  primary key(day,metric,source)
);
alter table public.cc_reach_daily enable row level security;
revoke all on public.cc_reach_daily from public, anon, authenticated;

create or replace function public.cc_reach_record(p_metric text, p_source text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  d date := (now() at time zone 'UTC')::date;
begin
  if p_metric is null or p_source is null
     or p_metric not in ('first_month','return_day','pending','converted')
     or p_source not in ('facebook','instagram','whatsapp','telegram','youtube','other','none')
     or (p_metric <> 'first_month' and p_source <> 'none')
  then return false; end if;
  insert into public.cc_reach_daily as t(day,metric,source,total)
  values (d,p_metric,p_source,1)
  on conflict (day,metric,source) do update set total=t.total+1 where t.total<1000000;
  delete from public.cc_reach_daily t where t.day < d-89;
  return true;
end $$;

create or replace function public.cc_reach_report()
returns table(day date,metric text,source text,total bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.cc_traffic_admins a join auth.users u on u.id=a.user_id
    where a.user_id=auth.uid() and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=now())
  ) then raise exception 'Administrator required' using errcode='42501'; end if;
  return query select t.day,t.metric,t.source,t.total from public.cc_reach_daily t
    where t.day between (now() at time zone 'UTC')::date-89 and (now() at time zone 'UTC')::date
    order by t.day desc,t.metric,t.source;
end $$;
revoke all on function public.cc_reach_record(text,text),public.cc_reach_report() from public,anon,authenticated;
grant execute on function public.cc_reach_record(text,text) to anon;
grant execute on function public.cc_reach_report() to authenticated;
commit;
