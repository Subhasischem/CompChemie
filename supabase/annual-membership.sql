begin;
create function public.cc_confirm_annual(p_user uuid,p_track text)
returns void language plpgsql security definer set search_path='' as $fn$
declare prior public.cc_memberships%rowtype;
        starts timestamptz := now();
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_track is null or p_track !~ '^([6-9]|1[012])$'
    or (p_track=any(public.cc_study_classes())) is not true then
   raise exception 'Class unavailable';
 end if;
 perform 1 from auth.users where id=p_user for update;
 select * into prior from public.cc_memberships where user_id=p_user for update;
 if prior.approved and prior.expires_at>now() then starts:=prior.expires_at; end if;
 -- Reuse existing verified-account and administrator protections.
 perform public.cc_membership_set(p_user,true,365);
 update public.cc_memberships set paid_track=p_track,
  expires_at=((starts at time zone 'Asia/Kolkata') + interval '1 year') at time zone 'Asia/Kolkata'
 where user_id=p_user;
end
$fn$;
revoke all on function public.cc_confirm_annual(uuid,text) from public,anon,authenticated;
grant execute on function public.cc_confirm_annual(uuid,text) to authenticated;
commit;
