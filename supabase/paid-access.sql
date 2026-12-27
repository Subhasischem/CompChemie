-- Apply once after secure-access-phase1 and Booster 2027. See docs/paid-access.md.
begin;
alter table public.cc_memberships add column paid_track text
  check (paid_track ~ '^(wb|cb|ic)([6-9]|1[012])$');

-- Preserve original approval and expiry. Unassigned students require admin review.
create or replace function public.cc_membership_status() returns text
language sql stable security definer set search_path='' as $fn$
 select case when not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then 'unverified'
 when public.cc_membership_admin() then 'admin'
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and m.approved and (m.expires_at is null or m.expires_at>now())) then case when exists(select 1 from public.cc_memberships where user_id=auth.uid() and paid_track is not null) then 'active' else 'unassigned' end
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and not m.approved) then 'revoked'
 when exists(select 1 from public.cc_memberships m where m.user_id=auth.uid() and m.approved) then 'expired'
 else 'pending' end
$fn$;

create function public.cc_paid_track() returns text
language sql stable security definer set search_path='' as $$
 select paid_track from public.cc_memberships
 where user_id=auth.uid() and public.cc_membership_status()='active'
$$;

create function public.cc_paid_list(p_offset integer default 0)
returns table(user_id uuid,email text,verified boolean,approved boolean,expires_at timestamptz,is_admin boolean,paid_track text)
language sql stable security definer set search_path='' as $$
 select l.*,m.paid_track from public.cc_membership_list(p_offset) l
 left join public.cc_memberships m using(user_id)
$$;

-- Only reviewed courses with a complete private inventory can accept payments.
create table public.cc_reviewed_courses (
 track text primary key check (track ~ '^(wb|cb|ic)([6-9]|1[012]) change. A student cannot mint a grant or choose their own course.
create function public.cc_confirm_payment(p_user uuid,p_track text,p_keep_expiry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if not public.cc_membership_admin() then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^(wb|cb|ic)([6-9]|1[012])$' or p_keep_expiry is null
 then raise exception 'Select a board and class'; end if;
 if not (p_track=any(public.cc_open_courses())) then raise exception 'Course files not ready'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if p_keep_expiry and (prior.approved is not true or prior.expires_at<=now()) then
   raise exception 'No current approval to preserve';
 end if;
 -- Reuse verified-email, ban and administrator checks from the original function.
 perform public.cc_membership_set(p_user,true,30);
 update public.cc_memberships set paid_track=p_track,
  expires_at=case when p_keep_expiry then prior.expires_at
    else (greatest(now(),prior.expires_at) at time zone 'Asia/Kolkata' + interval '1 month') at time zone 'Asia/Kolkata' end
 where user_id=p_user;
end $$;
create function public.cc_revoke_paid(p_user uuid) returns void
language sql security definer set search_path='' as $$
 select public.cc_membership_set(p_user,false,null)
$$;
revoke execute on function public.cc_membership_set(uuid,boolean,integer) from public,anon,authenticated;
revoke all on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) from public,anon,authenticated;
grant execute on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) to authenticated;

-- Intersect with existing policies, including for direct REST reads.
alter table public.cc_booster_2027 enable row level security;
create policy cc_paid_booster_limit on public.cc_booster_2027 as restrictive for select to authenticated
 using (public.cc_membership_admin() or
   (paper_id ~ '^(wb|cb|ic)(10|12)-[1-6]$' and split_part(paper_id,'-',1)=public.cc_paid_track()));
create policy cc_paid_storage_limit on storage.objects as restrictive for select to authenticated
 using (bucket_id <> 'cc-protected-content' or public.cc_membership_admin() or
   (name ~ '^tracks/(wb|cb|ic)([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
     and split_part(name,'/',2)=public.cc_paid_track()));
create policy cc_paid_storage_read on storage.objects for select to authenticated
 using (bucket_id='cc-protected-content' and split_part(name,'/',2)=public.cc_paid_track());
commit;
),
 reviewed_at timestamptz not null default now()
);
alter table public.cc_reviewed_courses enable row level security;
revoke all on public.cc_reviewed_courses from public,anon,authenticated;
create function public.cc_open_courses() returns text[]
language sql stable security definer set search_path='' as $
 select coalesce(array_agg(r.track order by r.track),array[]::text[])
 from public.cc_reviewed_courses r
 where exists (select from storage.objects where bucket_id='cc-protected-content' and name='worksheet-engine.html')
 and not exists (
  select from storage.objects src where src.bucket_id='cc-protected-content'
   and src.name not like '%/%' and src.name ~ '[.](js|html) change. A student cannot mint a grant or choose their own course.
create function public.cc_confirm_payment(p_user uuid,p_track text,p_keep_expiry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if not public.cc_membership_admin() then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^(wb|cb|ic)([6-9]|1[012])$' or p_keep_expiry is null
 then raise exception 'Select a board and class'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if p_keep_expiry and (prior.approved is not true or prior.expires_at<=now()) then
   raise exception 'No current approval to preserve';
 end if;
 -- Reuse verified-email, ban and administrator checks from the original function.
 perform public.cc_membership_set(p_user,true,30);
 update public.cc_memberships set paid_track=p_track,
  expires_at=case when p_keep_expiry then prior.expires_at
    else (greatest(now(),prior.expires_at) at time zone 'Asia/Kolkata' + interval '1 month') at time zone 'Asia/Kolkata' end
 where user_id=p_user;
end $$;
create function public.cc_revoke_paid(p_user uuid) returns void
language sql security definer set search_path='' as $$
 select public.cc_membership_set(p_user,false,null)
$$;
revoke execute on function public.cc_membership_set(uuid,boolean,integer) from public,anon,authenticated;
revoke all on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) from public,anon,authenticated;
grant execute on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) to authenticated;

-- Intersect with existing policies, including for direct REST reads.
alter table public.cc_booster_2027 enable row level security;
create policy cc_paid_booster_limit on public.cc_booster_2027 as restrictive for select to public
 using (public.cc_membership_admin() or
   (paper_id ~ '^(wb|cb|ic)(10|12)-[1-6]$' and split_part(paper_id,'-',1)=public.cc_paid_track()));
create policy cc_paid_storage_limit on storage.objects as restrictive for select to authenticated
 using (bucket_id <> 'cc-protected-content' or public.cc_membership_admin() or
   (name ~ '^tracks/(wb|cb|ic)([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
     and split_part(name,'/',2)=public.cc_paid_track()));
create policy cc_paid_storage_read on storage.objects for select to authenticated
 using (bucket_id='cc-protected-content' and split_part(name,'/',2)=public.cc_paid_track());
commit;

   and not exists (select from storage.objects dest where dest.bucket_id=src.bucket_id
    and dest.name='tracks/'||r.track||'/'||src.name)
 )
$;
revoke all on function public.cc_open_courses() from public;
grant execute on function public.cc_open_courses() to anon,authenticated;

-- Single atomic change. A student cannot mint a grant or choose their own course.
create function public.cc_confirm_payment(p_user uuid,p_track text,p_keep_expiry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if not public.cc_membership_admin() then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^(wb|cb|ic)([6-9]|1[012])$' or p_keep_expiry is null
 then raise exception 'Select a board and class'; end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if p_keep_expiry and (prior.approved is not true or prior.expires_at<=now()) then
   raise exception 'No current approval to preserve';
 end if;
 -- Reuse verified-email, ban and administrator checks from the original function.
 perform public.cc_membership_set(p_user,true,30);
 update public.cc_memberships set paid_track=p_track,
  expires_at=case when p_keep_expiry then prior.expires_at
    else (greatest(now(),prior.expires_at) at time zone 'Asia/Kolkata' + interval '1 month') at time zone 'Asia/Kolkata' end
 where user_id=p_user;
end $$;
create function public.cc_revoke_paid(p_user uuid) returns void
language sql security definer set search_path='' as $$
 select public.cc_membership_set(p_user,false,null)
$$;
revoke execute on function public.cc_membership_set(uuid,boolean,integer) from public,anon,authenticated;
revoke all on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) from public,anon,authenticated;
grant execute on function public.cc_confirm_payment(uuid,text,boolean),public.cc_paid_track(),public.cc_paid_list(integer),public.cc_revoke_paid(uuid) to authenticated;

-- Intersect with existing policies, including for direct REST reads.
alter table public.cc_booster_2027 enable row level security;
create policy cc_paid_booster_limit on public.cc_booster_2027 as restrictive for select to public
 using (public.cc_membership_admin() or
   (paper_id ~ '^(wb|cb|ic)(10|12)-[1-6]$' and split_part(paper_id,'-',1)=public.cc_paid_track()));
create policy cc_paid_storage_limit on storage.objects as restrictive for select to authenticated
 using (bucket_id <> 'cc-protected-content' or public.cc_membership_admin() or
   (name ~ '^tracks/(wb|cb|ic)([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
     and split_part(name,'/',2)=public.cc_paid_track()));
create policy cc_paid_storage_read on storage.objects for select to authenticated
 using (bucket_id='cc-protected-content' and split_part(name,'/',2)=public.cc_paid_track());
commit;
