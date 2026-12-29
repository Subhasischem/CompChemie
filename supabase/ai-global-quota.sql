-- Apply after phase14.sql. No learning or membership data are changed.
begin;
create table if not exists public.cc_ai_global_daily (
 day date primary key,
 used integer not null default 0 check (used >= 0)
);
alter table public.cc_ai_global_daily enable row level security;
revoke all on public.cc_ai_global_daily from public, anon, authenticated;

-- Serialize global reservations by UTC day. Only charge a reservation when
-- both the global ceiling and the existing per-user quota permit the request.
create or replace function public.cc_ai_reserve_request(p_user uuid,p_daily_limit integer)
returns text language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'UTC')::date;
        current_used integer;
begin
 if p_user is null or p_daily_limit is null or p_daily_limit not between 1 and 10000 then
  raise exception 'Invalid AI quota configuration';
 end if;
 insert into public.cc_ai_global_daily(day,used) values(today,0)
 on conflict(day) do nothing;
 select used into strict current_used from public.cc_ai_global_daily
 where day=today for update;
 if current_used>=p_daily_limit then return 'global_limit'; end if;
 if public.cc_ai_take_quota(p_user) is not true then return 'user_limit'; end if;
 update public.cc_ai_global_daily set used=used+1 where day=today;
 return 'allowed';
end;
$$;
revoke all on function public.cc_ai_reserve_request(uuid,integer) from public,anon,authenticated;
grant execute on function public.cc_ai_reserve_request(uuid,integer) to service_role;
commit;
