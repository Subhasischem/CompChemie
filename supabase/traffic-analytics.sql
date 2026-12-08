begin;
create table if not exists public.cc_traffic_admins(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.cc_traffic_daily(day date not null, platform text not null check(platform in ('web','android_browser')), module text not null check(module in ('home','worksheet','pyq','organic','ncert','physical','exam','lab','offline','ai','classroom','account','downloads','sharing','pwa')), event text not null check(event in ('page_view','worksheet_generated','worksheet_shared','practice_completed','release_click')), total bigint not null default 0 check(total>=0),primary key(day,platform,module,event));
alter table public.cc_traffic_admins enable row level security;
alter table public.cc_traffic_daily enable row level security;
revoke all on public.cc_traffic_admins,public.cc_traffic_daily from public,anon,authenticated;
create or replace function public.cc_traffic_record(p_platform text,p_module text,p_event text) returns boolean language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'UTC')::date;
begin
 if p_platform is null or p_module is null or p_event is null or p_platform not in ('web','android_browser') or p_module not in ('home','worksheet','pyq','organic','ncert','physical','exam','lab','offline','ai','classroom','account','downloads','sharing','pwa') or p_event not in ('page_view','worksheet_generated','worksheet_shared','practice_completed','release_click') then return false; end if;
 if (p_event in ('worksheet_generated','worksheet_shared') and p_module<>'worksheet') or (p_event='release_click' and p_module<>'downloads') or (p_event='practice_completed' and p_module not in ('pyq','organic','ncert','physical','exam','worksheet')) then return false; end if;
 insert into public.cc_traffic_daily as t(day,platform,module,event,total) values(d,p_platform,p_module,p_event,1) on conflict(day,platform,module,event) do update set total=t.total+1 where t.total<1000000;
 return true;
end $$;
create or replace function public.cc_traffic_report(p_days integer default 30) returns table(day date,platform text,module text,event text,total bigint) language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.cc_traffic_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_days is null or p_days not in (1,7,30,90) then raise exception 'Invalid report range'; end if;
 return query select t.day,t.platform,t.module,t.event,t.total from public.cc_traffic_daily t where t.day >= (now() at time zone 'UTC')::date-(p_days-1) order by t.day desc,t.module,t.platform,t.event;
end $$;
revoke all on function public.cc_traffic_record(text,text,text),public.cc_traffic_report(integer) from public,anon,authenticated;
grant execute on function public.cc_traffic_record(text,text,text) to anon,authenticated;
grant execute on function public.cc_traffic_report(integer) to authenticated;
commit;
