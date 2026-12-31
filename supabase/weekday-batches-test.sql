-- Disposable fixture only. Every URL and user below is synthetic.
begin;
do $$
declare
 admin_id uuid:=gen_random_uuid(); bundle uuid:=gen_random_uuid(); single_id uuid:=gen_random_uuid();
 subjects text[]:=array['Mathematics','English','Physics','Bengali','Chemistry','Hindi','Biology','History','Geography','Computer'];
 mon timestamptz:=(date_trunc('week',now() at time zone 'Asia/Kolkata')+interval '7 days 17 hours') at time zone 'Asia/Kolkata';
 start_at timestamptz; room text; room6 text; slot6 uuid; slot7 uuid; bad record;
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data)
 select id,now(),'{}'::jsonb from unnest(array[admin_id,bundle,single_id]) id;
 insert into public.cc_traffic_admins(user_id) values(admin_id);
 insert into public.cc_memberships(user_id,paid_track,approved,expires_at,weekly_plan,weekly_subject)
 values(bundle,'6',true,now()+interval '30 days','all',null),
       (single_id,'7',true,now()+interval '30 days','month','Mathematics');
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert not has_function_privilege('anon','public.cc_book_weekly(text,text,timestamptz,integer,text)','execute');
 for bad in select * from (values
   ('English',mon,120),('Mathematics',mon+interval '30 minutes',120),
   ('Mathematics',mon,60),('Mathematics',mon+interval '5 days',120),
   ('Computer',mon+interval '6 days 2 hours',120)
 ) as x(topic,starts,minutes) loop
  begin
   perform public.cc_book_weekly('6',bad.topic,bad.starts,bad.minutes,'https://meet.google.com/abc-defg-hij');
   raise exception 'Accepted off-timetable booking';
  exception when check_violation then null;end;
 end loop;
 for g in 6..12 loop
  for i in 1..10 loop
   start_at:=mon+make_interval(days=>(i-1)/2,hours=>2*((i-1)%2));
   room:='https://meet.google.com/aa'||chr(97+g)||'-abcd-aa'||chr(97+i);
   perform public.cc_book_weekly(g::text,subjects[i],start_at,120,room);
   if g=6 and i=1 then room6:=room;end if;
  end loop;
 end loop;
 assert (select count(*) from public.cc_weekly_schedule())=70;
 assert (select count(*) from (select starts from public.cc_weekly_schedule()
  group by starts having count(distinct grade)=7 and count(distinct meet)=7) parallel_slots)=10;
 select id into strict slot6 from public.cc_weekly_schedule() where grade='6' and topic='Mathematics';
 select id into strict slot7 from public.cc_weekly_schedule() where grade='7' and topic='Mathematics';
 begin
  perform public.cc_book_weekly('7','Mathematics',mon+interval '7 days',120,room6);
  raise exception 'Allowed shared room';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.cc_book_weekly('6','English',mon+interval '7 days 2 hours',120,room6);
  raise exception 'Allowed shared subject room';
 exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',bundle::text,true);
 assert (select count(*) from public.cc_weekly_schedule())=10;
 assert not exists(select from public.cc_weekly_schedule() where grade<>'6' or minutes<>120);
 perform public.cc_set_whatsapp('919000000001',true);
 begin
  perform public.cc_book_weekly('6','Mathematics',mon+interval '7 days',120,room6);
  raise exception 'Non-admin scheduled a batch';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',single_id::text,true);
 perform public.cc_set_whatsapp('919000000002',true);
 assert (select id from public.cc_weekly_schedule())=slot7;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 assert (select user_id from public.cc_weekly_recipients(slot6))=bundle;
 assert (select user_id from public.cc_weekly_recipients(slot7))=single_id;
 perform public.cc_cancel_weekly(slot6);
 assert not exists(select from public.cc_weekly_recipients(slot6));
 assert (select user_id from public.cc_weekly_recipients(slot7))=single_id;
 perform public.cc_book_weekly('6','Mathematics',mon,120,room6);
end $$;
rollback;
