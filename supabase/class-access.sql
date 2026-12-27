-- Apply after paid-access.sql. paid_track now stores only the paid class.
begin;
alter table public.cc_memberships drop constraint cc_memberships_paid_track_check;
update public.cc_memberships set paid_track=substr(paid_track,3) where paid_track is not null;
alter table public.cc_memberships add constraint cc_memberships_paid_track_check
 check (paid_track ~ '^([6-9]|1[012])$');
-- Board packages cannot be silently marked as reviewed all-board class bundles.
alter table public.cc_reviewed_courses drop constraint cc_reviewed_courses_track_check;
alter table public.cc_reviewed_courses add constraint cc_reviewed_courses_track_check
 check (track ~ '^([6-9]|1[012])$');
create or replace function public.cc_open_courses() returns text[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(r.track order by r.track::int),array[]::text[])
 from public.cc_reviewed_courses r
 where exists (select from storage.objects where bucket_id='cc-protected-content' and name='worksheet-engine.html')
 and not exists (
  select from storage.objects src where src.bucket_id='cc-protected-content'
   and src.name not like '%/%' and src.name ~ '[.](js|html)$'

   and not exists (select from storage.objects dest where dest.bucket_id=src.bucket_id
    and dest.name='classes/'||r.track||'/'||src.name)
 )
$$;
revoke all on function public.cc_open_courses() from public;
grant execute on function public.cc_open_courses() to anon,authenticated;

-- Single atomic change. A student cannot mint a grant or choose their own course.
create or replace function public.cc_confirm_payment(p_user uuid,p_track text,p_keep_expiry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if not public.cc_membership_admin() then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^([6-9]|1[012])$' or p_keep_expiry is null
 then raise exception 'Select a class'; end if;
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

alter policy cc_paid_booster_limit on public.cc_booster_2027
 using ((select public.cc_membership_admin()) or
  (paper_id ~ '^(cb|wb|ic)(10|12)-[1-6]$' and substr(paper_id,3,2)=(select public.cc_paid_track())));
alter policy cc_paid_storage_limit on storage.objects
 using (bucket_id <> 'cc-protected-content' or (select public.cc_membership_admin()) or
   (name ~ '^classes/([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
     and split_part(name,'/',2)=(select public.cc_paid_track())));
alter policy cc_paid_storage_read on storage.objects
 using (bucket_id='cc-protected-content' and name like 'classes/%' and split_part(name,'/',2)=(select public.cc_paid_track()));
commit;
