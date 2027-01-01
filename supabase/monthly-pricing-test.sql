begin;
insert into public.cc_study_offers(grade) values(7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid;
 monday date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 r record; old_plan text; paid_until timestamptz;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data)
 values(a,now(),'{}'),(s,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins values(a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 t:=public.cc_save_managed(array['cb'],null,null,'teacher','Tutor CB',array[7],array['Mathematics'],false);
 for r in select d,b.* from unnest(array[monday,monday+7]) d cross join lateral public.cc_program_slots('cb',d) b
  where b.grade='7' and b.subject='Mathematics' and b.starts>now() and b.starts<=now()+interval '7 days' loop
  perform public.cc_staff_week('cb',r.d,jsonb_build_array(jsonb_build_object('grade','7','subject',r.subject,
    'teacher',t,'starts',r.starts,'meet','https://meet.google.com/abc-defg-acb')));
 end loop;
 perform public.cc_set_admissions('cb','7','[{"subject":"Mathematics","capacity":1,"mode":"open"}]');
 foreach old_plan in array array['month','year'] loop
  perform set_config('request.jwt.claim.sub',s::text,true);
  begin
   perform public.cc_admission_action('cb','7',old_plan,'Mathematics','reserve');
   raise exception 'Stale checkout accepted';
  exception when invalid_parameter_value then null;end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin
   perform public.cc_studio_confirm('cb',s,'7',old_plan,'Mathematics',null,'STALE123');
   raise exception 'Stale approval accepted';
  exception when raise_exception then if sqlerrm<>'Invalid reference or plan' then raise;end if;end;
  begin
   perform public.cc_confirm_student_plan('cb',s,'7',old_plan,'Mathematics',null);
   raise exception 'Stale membership accepted';
  exception when raise_exception then if sqlerrm<>'Invalid class or plan' then raise;end if;end;
 end loop;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_admission_action('cb','7','month_299','Mathematics','reserve')->>'result'='reserved';
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.cc_studio_confirm('cb',s,'7','month_299','Mathematics',null,'MONTH299');
 assert exists(select from public.cc_studio_payments where member_id=s and plan='month' and amount=299 and not renewal);
 assert exists(select from public.cc_memberships where user_id=s and weekly_plan='month' and weekly_subject='Mathematics');
 -- A previously paid annual term keeps all remaining time on monthly renewal.
 paid_until:=now()+interval '6 months';
 update public.cc_memberships set weekly_plan='year',expires_at=paid_until where user_id=s;
 perform public.cc_studio_confirm('cb',s,'7','month_299','Mathematics',paid_until,'RENEW299');
 assert exists(select from public.cc_memberships where user_id=s and weekly_plan='month' and expires_at>paid_until);
 assert exists(select from public.cc_studio_payments where member_id=s and plan='month' and amount=299 and renewal);
 raise notice 'PASS monthly pricing, stale checkout rejection and prepaid time protection';
end $$;
rollback;
