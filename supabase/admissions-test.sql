-- Disposable membership fixture only. Use real planner functions and synthetic rooms.
begin;
insert into public.cc_study_offers(grade) values (7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); t uuid;
 today_mon date:=date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
 rules jsonb; report jsonb; r record; booked uuid; i int:=0; v uuid; old_expiry timestamptz;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data)
 values(a,now(),'{}'),(s,now(),'{"cc_portal":"student"}'),(other,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins values(a);
 assert not has_table_privilege('authenticated','public.cc_admission_rules','UPDATE');
 assert not has_table_privilege('anon','public.cc_admission_requests','SELECT');
 assert not has_table_privilege('authenticated','public.cc_seat_holds','SELECT');
 assert not has_function_privilege('anon','public.cc_admission_action(text,text,text,text)','execute');
 assert not has_function_privilege('authenticated','public.cc_admission_rows(text,uuid)','execute');
 assert has_function_privilege('anon','public.cc_admissions(text,uuid)','execute');
 perform set_config('request.jwt.claim.sub',s::text,true);
 report:=public.cc_admissions('7');
 assert jsonb_array_length(report->'rows')=10;
 assert not exists(select from jsonb_array_elements(report->'rows') x where x->>'state'<>'unavailable' or x?'capacity' or x?'revision' or x?'held');
 begin perform public.cc_admissions('7',other);raise exception 'wrong account';exception when insufficient_privilege then null;end;
 begin perform public.cc_set_admissions('7','[]');raise exception 'settings leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_admission_queue('7',0);raise exception 'queue leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_close_request(null);raise exception 'queue mutation';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.cc_studio_confirm(s,'7','all',null,null,'EMPTY000');
  raise exception 'charged closed bundle';exception when sqlstate 'P3201' then null;end;
 select jsonb_agg(jsonb_build_object('subject',c.subject,'capacity',1,'mode','open','verified',true))
 into rules from public.cc_subject_catalog() c where c.grade='7';
 begin perform public.cc_set_admissions('7',jsonb_build_array((rules->0)-'verified'));
  raise exception 'no host confirmation';exception when invalid_parameter_value then null;end;
 perform public.cc_set_admissions('7',rules);
 begin perform public.cc_set_admissions('7',rules);raise exception 'stale rules';exception when serialization_failure then null;end;
 assert public.cc_plan_readiness('7',null,null)='soon';
 begin perform public.cc_confirm_student_plan(s,'7','year','Physics',null);
  raise exception 'bypassed unavailable class';exception when sqlstate 'P3201' then null;end;
 assert not exists(select from public.cc_studio_payments where member_id=s);
 perform set_config('request.jwt.claim.sub',s::text,true);
 perform public.cc_admission_action('7','all',null,'join');
 perform public.cc_admission_action('7','all',null,'join');
 assert (select count(*) from public.cc_admission_requests where person=s)=1;
 perform public.cc_admission_action('7','all',null,'leave');
 assert not exists(select from public.cc_admission_requests where person=s);
 perform public.cc_admission_action('7','all',null,'join');
 begin perform public.cc_admission_action('7','all',null,'reserve');
  raise exception 'unchecked QR';exception when sqlstate 'P3201' then null;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert (public.cc_admission_queue('7',0)->>'total')::int=1;
 t:=public.cc_save_managed(null,null,'teacher','Tutor',array[7],array(select subject from public.cc_subject_catalog() where grade='7'),false);
 for r in select d,b.subject from unnest(array[today_mon,today_mon+7]) d
  cross join lateral public.cc_batch_slots(d) b where b.grade='7'
  and b.starts>now() and b.starts<=now()+interval '7 days' order by b.subject loop
  i:=i+1;
  perform public.cc_staff_week(r.d,jsonb_build_array(jsonb_build_object('grade','7','subject',r.subject,'teacher',t,
   'meet','https://meet.google.com/abc-defg-aa'||chr(97+i))));
  if i=9 then
   assert public.cc_plan_readiness('7',null,null)='soon';
   assert public.cc_plan_readiness('7',r.subject,null)='available';
  end if;
 end loop;
 assert i=10 and public.cc_plan_readiness('7',null,null)='available';
 v:=public.cc_save_managed(null,null,'student','Learner',array[7],array['English'],false);
 assert public.cc_plan_readiness('7',null,null)='full';
 assert public.cc_plan_readiness('7','Mathematics',null)='available';
 update public.cc_managed_people set archived=true where id=v;
 perform set_config('request.jwt.claim.sub',s::text,true);
 assert public.cc_admission_action('7','all',null,'reserve')->>'result'='reserved';
 assert public.cc_plan_readiness('7','English',s)='available';
 assert public.cc_plan_readiness('7','English',other)='full';
 perform set_config('request.jwt.claim.sub',other::text,true);
 begin perform public.cc_admission_action('7','month','English','reserve');
  raise exception 'oversold';exception when sqlstate 'P3201' then null;end;
 perform public.cc_admission_action('7','month','English','join');
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.cc_save_managed(null,null,'student','Another',array[7],array['English'],false);
  raise exception 'ignored hold';exception when sqlstate 'P3201' then null;end;
 begin perform public.cc_studio_confirm(other,'7','month','English',null,'CHECK001');
  raise exception 'sold reserved seat';exception when sqlstate 'P3201' then null;end;
 update public.cc_seat_holds set expires_at=now()-interval '1 minute' where person=s;
 assert public.cc_plan_readiness('7','English',other)='available';
 select id into booked from public.cc_weekly_sessions where subject='Hindi' and grade='7' and starts>now();
 perform public.cc_cancel_weekly(booked);
 assert public.cc_plan_readiness('7',null,s)='soon';
 begin perform public.cc_studio_confirm(s,'7','all',null,null,'CHECK002');
  raise exception 'cancelled session';exception when sqlstate 'P3201' then null;end;
 assert not exists(select from public.cc_studio_payments where member_id in (s,other));
 update public.cc_weekly_sessions set cancelled_at=null where id=booked;
 perform public.cc_studio_confirm(s,'7','all',null,null,'CHECK003');
 assert not exists(select from public.cc_admission_requests where person=s);
 assert not exists(select from public.cc_seat_holds where person=s);
 assert public.cc_plan_readiness('7',null,other)='full';
 select expires_at into old_expiry from public.cc_memberships where user_id=s;
 perform public.cc_studio_confirm(s,'7','all',null,old_expiry,'CHECK004');
 assert (select expires_at>old_expiry from public.cc_memberships where user_id=s);
 perform public.cc_close_request((select id from public.cc_admission_requests where person=other));
 assert (public.cc_admission_queue('7',0)->>'total')::int=0;
 raise notice 'PASS Phase 3.2 admission controls, limits, waiting lists, holds, cancellation and renewals';
end $$;
rollback;
