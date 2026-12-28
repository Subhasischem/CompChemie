begin;
alter table public.cc_memberships drop constraint cc_memberships_paid_track_check;
alter table public.cc_memberships add constraint cc_memberships_paid_track_check
 check (paid_track='teacher' or paid_track ~ '^([6-9]|1[012])$');

create function public.cc_confirm_teacher(p_user uuid,p_teacher_verified boolean)
returns void language plpgsql security definer set search_path='' as $fn$
declare prior public.cc_memberships%rowtype;
 starts timestamptz:=now();
begin
 if public.cc_membership_admin() is not true or p_teacher_verified is not true then
  raise insufficient_privilege;
 end if;
 perform 1 from auth.users where id=p_user for update;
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
revoke all on function public.cc_confirm_teacher(uuid,boolean) from public,anon,authenticated;
grant execute on function public.cc_confirm_teacher(uuid,boolean) to authenticated;

alter policy cc_study_read on public.cc_study_units using (
 (select public.cc_membership_admin()) or (select public.cc_paid_track()) in (grade::text,'teacher'));
alter policy cc_paid_booster_limit on public.cc_booster_2027 using (
 (select public.cc_membership_admin()) or
 (paper_id ~ '^(cb|wb|ic)(10|12)-[1-6]$' and (select public.cc_paid_track()) in (substr(paper_id,3,2),'teacher')));
alter policy cc_paid_storage_limit on storage.objects using (
 bucket_id <> 'cc-protected-content' or (select public.cc_membership_admin()) or
 ((select public.cc_paid_track())='teacher' and
 name ~ '^(worksheet-engine[.]html|pyq-records[.]js|pyq-images-[0-9]+[.]js|organic-data[.]js|organic-images-[0-9]+[.]js|xtract-[0-9]{2}(-images-[0-9]+)?[.]js|physical-[0-9]{2}(-images-[0-9]+)?[.]js)$') or
 (name ~ '^classes/([6-9]|1[012])/[a-z0-9-]+[.](js|html)$'
 and split_part(name,'/',2)=(select public.cc_paid_track())
 and split_part(name,'/',2)=any(public.cc_open_courses())));

create or replace function public.cc_class_recipients(p_class text)
returns table(user_id uuid,email text,digits text)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 return query select w.user_id,u.email::text,w.digits
 from public.cc_class_whatsapp w join public.cc_memberships m on m.user_id=w.user_id
 join auth.users u on u.id=w.user_id
 where p_class in ('6','7','8','9','10','11','12') and m.paid_track in (p_class,'teacher')
 and m.approved and (m.expires_at is null or m.expires_at>now())
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end
$fn$;
commit;
