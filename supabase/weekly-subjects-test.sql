-- Run in the disposable membership fixture only.
begin;
insert into public.cc_study_offers(grade) values (7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 admin_id uuid:=gen_random_uuid(); single_id uuid:=gen_random_uuid(); multi_id uuid:=gen_random_uuid();
 annual_id uuid:=gen_random_uuid(); old_id uuid:=gen_random_uuid(); slot uuid; candidate record;
 first_day timestamp:=date_trunc('week',now() at time zone 'Asia/Kolkata')+interval '7 days';
 room text:='https://meet.google.com/abc-defg-hij';
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) select x,now(),'{}'::jsonb
 from unnest(array[admin_id,single_id,multi_id,annual_id,old_id]) x;
 insert into public.cc_traffic_admins(user_id) values(admin_id);
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert not has_table_privilege('authenticated','public.cc_weekly_sessions','SELECT');
 assert not has_function_privilege('anon','public.cc_weekly_schedule()','execute');
 assert not has_function_privilege('authenticated','public.cc_class_recipients(text)','execute');
 assert (select count(*) from public.cc_subject_catalog())=70;
 assert (select count(*) from (
  select grade from public.cc_subject_catalog() where grade::int between 6 and 12 group by grade
  having count(distinct subject)=10 and count(*) filter(where subject='Mathematics')=1
 ) complete_grades)=7;
 assert has_function_privilege('anon','public.cc_subject_catalog()','execute');
 assert not has_function_privilege('anon','public.cc_confirm_student_plan(uuid,text,text,text,timestamptz)','execute');
 perform public.cc_confirm_student_plan(single_id,'7','month','Physics',null);
 perform public.cc_confirm_student_plan(multi_id,'7','all',null,null);
 perform public.cc_confirm_student_plan(annual_id,'7','year','Mathematics',null);
 insert into public.cc_memberships(user_id,paid_track,approved,expires_at) values(old_id,'7',true,now()+interval '2 months');
 assert (select expires_at from public.cc_memberships where user_id=annual_id)=((now() at time zone 'Asia/Kolkata')+interval '1 year') at time zone 'Asia/Kolkata';
 assert (select count(*) from public.cc_memberships where user_id in(single_id,multi_id)
  and expires_at=((now() at time zone 'Asia/Kolkata')+interval '1 month') at time zone 'Asia/Kolkata')=2;
 begin
  perform public.cc_confirm_student_plan(single_id,'7','all',null,(select expires_at from public.cc_memberships where user_id=single_id));
  raise exception 'upgraded old time';
 exception when raise_exception then if sqlerrm not like 'Change coverage%' then raise;end if;end;
 begin
  perform public.cc_confirm_student_plan(single_id,'7','month','Physics',null);
  raise exception 'stale confirmation';
 exception when raise_exception then if sqlerrm not like 'Membership changed%' then raise;end if;end;
 for candidate in select subject,row_number() over(order by subject) as pos from public.cc_subject_catalog() where grade='7' loop
  perform public.cc_book_weekly('7',candidate.subject,(first_day+make_interval(hours=>candidate.pos::integer)) at time zone 'Asia/Kolkata',45,room);
 end loop;
 begin
  perform public.cc_book_weekly('7','Computer',(first_day+interval '1 hour 15 minutes') at time zone 'Asia/Kolkata',30,room);
  raise exception 'overlap';
 exception when exclusion_violation then null;end;
 select id into slot from public.cc_weekly_sessions where grade='7' and subject='Physics';
 begin
  perform public.cc_book_weekly('7','Physics',(first_day+interval '6 days 23 hours 59 minutes') at time zone 'Asia/Kolkata',30,room);
  raise exception 'duplicate';
 exception when unique_violation then null;end;
 perform set_config('request.jwt.claim.sub',single_id::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=1;
 assert (select topic from public.cc_weekly_schedule())='Physics';
 assert (select count(*) from public.cc_subject_plans(array[single_id,multi_id]))=1;
 begin perform public.cc_weekly_recipients(slot);raise exception 'roster leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_confirm_student_plan(single_id,'7','all',null,null);raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform public.cc_set_whatsapp('919000000001',true);
 perform set_config('request.jwt.claim.sub',multi_id::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=10;
 assert (select count(distinct topic) from public.cc_weekly_schedule())=10;
 assert exists(select from public.cc_weekly_schedule() where topic='Mathematics');
 perform set_config('request.jwt.claim.sub',annual_id::text,true);
 assert (select topic from public.cc_weekly_schedule())='Mathematics';
 perform public.cc_set_whatsapp('919000000002',true);
 perform set_config('request.jwt.claim.sub',old_id::text,true);
 assert (select topic from public.cc_weekly_schedule())='Chemistry';
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert (select user_id from public.cc_weekly_recipients(slot))=single_id;
 perform public.cc_cancel_weekly(slot);
 assert not exists(select from public.cc_weekly_recipients(slot));
 perform public.cc_revoke_paid(multi_id);
 perform set_config('request.jwt.claim.sub',multi_id::text,true);
 assert not exists(select from public.cc_weekly_schedule());
end $$;
rollback;
