-- Disposable fixture only. Exercise the actual roster, reservations and approval path.
begin;
insert into public.cc_study_offers(grade) values(7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); next_student uuid:=gen_random_uuid();
 t uuid; pupil uuid; monday date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 old_expiry timestamptz;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data)
 values(a,now(),'{}'),(s,now(),'{"cc_portal":"student"}'),(next_student,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins values(a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert (select count(*) from generate_series(6,12) g cross join lateral
   public.cc_admission_rows(g::text,null) r where r.mode='open' and r.capacity=30)=70;
 assert public.cc_plan_readiness('7','English',null)='soon';
 begin perform public.cc_set_admissions('7','[{"subject":"English","mode":"open","capacity":31,"verified":true}]');
  raise exception 'accepted 31';exception when invalid_parameter_value then null;end;
 perform public.cc_set_admissions('7','[{"subject":"Hindi","mode":"open","capacity":12}]');
 assert (select capacity=12 from public.cc_admission_rows('7',null) where subject='Hindi');
 t:=public.cc_save_managed(null,null,'teacher','Tutor',array[7],array['English'],false);
 if (select starts<=now() from public.cc_batch_slots(monday) where grade='7' and subject='English')
 then monday:=monday+7;end if;
 perform public.cc_staff_week(monday,jsonb_build_array(jsonb_build_object('grade','7','subject','English',
   'teacher',t,'meet','https://meet.google.com/abc-defg-xyz')));
 assert public.cc_plan_readiness('7','English',null)='available';
 for i in 1..29 loop
  pupil:=public.cc_save_managed(null,null,'student','Student '||i,array[7],array['English'],false);
 end loop;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_admission_action('7','month','English','reserve')->>'result'='reserved';
 assert public.cc_membership_status()='pending';
 assert public.cc_plan_readiness('7','English',s)='available';
 assert public.cc_plan_readiness('7','English',next_student)='full';
 begin perform public.cc_studio_confirm(s,'7','month','English',null,'TEST030');
  raise exception 'student self approved payment';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',next_student::text,true);
 begin perform public.cc_admission_action('7','month','English','reserve');
  raise exception 'reserved 31';exception when sqlstate 'P3201' then null;end;
 assert public.cc_admission_action('7','month','English','join')->>'result'='joined';
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.cc_studio_confirm(s,'7','month','English',null,'TEST030');
 assert (select enrolled=30 and held=0 and state='full' from public.cc_admission_rows('7',null) where subject='English');
 select expires_at into old_expiry from public.cc_memberships where user_id=s;
 perform public.cc_studio_confirm(s,'7','year','English',old_expiry,'RENEW030');
 begin perform public.cc_studio_confirm(next_student,'7','month','English',null,'TEST031');
  raise exception 'approved 31';exception when sqlstate 'P3201' then null;end;
 assert not exists(select from public.cc_studio_payments where member_id=next_student);
 update public.cc_managed_people set archived=true where id=pupil;
 assert public.cc_plan_readiness('7','English',next_student)='available';
 perform public.cc_save_managed(null,null,'student','Last seat',array[7],array['English'],false);
 perform public.cc_set_admissions('7','[{"subject":"English","mode":"closed"}]');
 assert public.cc_plan_readiness('7','English',null)='unavailable';
 begin update public.cc_managed_people set archived=false where id=pupil;
  raise exception 'restored 31 while paused';exception when sqlstate 'P3201' then null;end;
 raise notice 'PASS 70 automatic batches, seat 30, waiting list at 31, payment verification, renewals, releases and managed caps';
end $$;
rollback;
