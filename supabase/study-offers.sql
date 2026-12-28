-- Separate the reviewed revision plan from the full private-file inventory.
begin;
create table public.cc_study_offers(
 grade smallint primary key check (grade between 6 and 12)
);
alter table public.cc_study_offers enable row level security;
revoke all on public.cc_study_offers from public,anon,authenticated;
create function public.cc_study_classes() returns text[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(o.grade::text order by o.grade), array[]::text[])
 from public.cc_study_offers o
 where 5=(select count(distinct u.unit) from public.cc_study_units u
  where u.grade=o.grade and btrim(u.notes)<>'' and btrim(u.title)<>'' and btrim(u.example)<>''
   and jsonb_array_length(u.items)=5
   and not exists (select from jsonb_array_elements(u.items) x
     where coalesce(btrim(x->>0),'')='' or coalesce(btrim(x->>1),'')=''))
 and (o.grade not in (10,12) or 18=(
   select count(distinct b.paper_id) from public.cc_booster_2027 b
    where b.paper_id ~ ('^(cb|ic|wb)'||o.grade::text||'-[1-6]$')
     and jsonb_array_length(b.items)=10
     and not exists (select from jsonb_array_elements(b.items) x
       where coalesce(btrim(x->>0),'')='' or coalesce(btrim(x->>1),'')='')));
$$;
revoke all on function public.cc_study_classes() from public;
grant execute on function public.cc_study_classes() to anon,authenticated;
create or replace function public.cc_confirm_payment(p_user uuid,p_track text,p_keep_expiry boolean)
returns void language plpgsql security definer set search_path='' as $$
declare prior public.cc_memberships%rowtype;
begin
 if not public.cc_membership_admin() then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^([6-9]|1[012])$' or p_keep_expiry is null
 then raise exception 'Select a class'; end if;
 if not (p_track=any(public.cc_open_courses()) or p_track=any(public.cc_study_classes())) then raise exception 'Course files not ready'; end if;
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


-- Even staged assets stay inaccessible until the full class library is reviewed.
alter policy cc_paid_storage_limit on storage.objects
 using (bucket_id <> 'cc-protected-content' or (select public.cc_membership_admin()) or
   (name ~ '^classes/([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
     and split_part(name,'/',2)=(select public.cc_paid_track())
     and split_part(name,'/',2)=any(public.cc_open_courses())));

commit;
