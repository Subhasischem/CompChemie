begin;
-- Additive membership infrastructure. Requires the existing traffic analytics migration.
create table if not exists public.cc_memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 approved boolean not null default false,
 expires_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.cc_memberships enable row level security;
revoke all on public.cc_memberships from public,anon,authenticated;
create or replace function public.cc_membership_admin() returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.cc_traffic_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
$fn$;
create or replace function public.cc_membership_status() returns text
language sql stable security definer set search_path='' as $fn$
 select case when not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then 'unverified'
 when public.cc_membership_admin() then 'admin'
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and m.approved and (m.expires_at is null or m.expires_at>now())) then 'active'
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and not m.approved) then 'revoked'
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and m.approved) then 'expired'
 else 'pending' end
$fn$;
create or replace function public.cc_membership_list(p_offset integer default 0) returns table(user_id uuid,email text,verified boolean,approved boolean,expires_at timestamptz,is_admin boolean)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if not public.cc_membership_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_offset is null or p_offset<0 then raise exception 'Invalid offset';end if;
 return query select u.id,u.email::text,u.email_confirmed_at is not null,coalesce(m.approved,false),m.expires_at,exists(select 1 from public.cc_traffic_admins a where a.user_id=u.id) from auth.users u left join public.cc_memberships m on m.user_id=u.id order by u.created_at desc,u.id limit 100 offset p_offset;
end $fn$;
create or replace function public.cc_membership_set(p_user uuid,p_approved boolean,p_days integer default null) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if not public.cc_membership_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 if p_user is null or p_approved is null or (p_days is not null and p_days not in (30,90,180,365)) then raise exception 'Invalid membership';end if;
 if exists(select 1 from public.cc_traffic_admins a where a.user_id=p_user) then raise exception 'Administrator accounts are managed separately';end if;
 if p_approved and not exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Verified account required';end if;
 insert into public.cc_memberships(user_id,approved,expires_at) values(p_user,p_approved,case when p_approved and p_days is not null then now()+make_interval(days=>p_days) else null end)
 on conflict(user_id) do update set approved=excluded.approved,expires_at=excluded.expires_at,updated_at=now();
end $fn$;
revoke all on function public.cc_membership_admin(),public.cc_membership_status(),public.cc_membership_list(integer),public.cc_membership_set(uuid,boolean,integer) from public,anon,authenticated;
grant execute on function public.cc_membership_admin(),public.cc_membership_status(),public.cc_membership_list(integer),public.cc_membership_set(uuid,boolean,integer) to authenticated;
commit;
