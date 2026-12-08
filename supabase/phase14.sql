begin;
create table if not exists public.cc_ai_daily (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 used integer not null check (used between 1 and 10),
 primary key(user_id,day)
);
alter table public.cc_ai_daily enable row level security;
revoke all on public.cc_ai_daily from public, anon, authenticated;
create or replace function public.cc_ai_take_quota(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
 insert into public.cc_ai_daily(user_id,day,used)
 values(p_user,(now() at time zone 'UTC')::date,1)
 on conflict(user_id,day) do update set used=public.cc_ai_daily.used+1
 where public.cc_ai_daily.used<10 returning used into n;
 return n is not null;
end;
$$;
revoke all on function public.cc_ai_take_quota(uuid) from public, anon, authenticated;
grant execute on function public.cc_ai_take_quota(uuid) to service_role;
commit;
