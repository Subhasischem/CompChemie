-- Disposable membership fixture only.
begin;
insert into public.cc_study_offers(grade) values(7) on conflict do nothing;
delete from public.cc_study_units where grade=7;
insert into public.cc_study_units select 7,u,'Study','Notes','Example',
 '[["Q","A"],["Q","A"],["Q","A"],["Q","A"],["Q","A"]]'::jsonb from generate_series(1,5) u;
do $$
declare
 a uuid:=gen_random_uuid();s uuid:=gen_random_uuid();t uuid:=gen_random_uuid();
 m date:=date_trunc('month',now() at time zone 'Asia/Kolkata')::date;
 report jsonb; expiry timestamptz;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
  (a,'admin69@example.invalid',now(),'{}'),(s,'studio7@example.invalid',now(),'{"cc_portal":"student"}'),
  (t,'studioT@example.invalid',now(),'{"cc_portal":"teacher"}');
 insert into public.cc_traffic_admins(user_id) values(a);
 assert not has_table_privilege('authenticated','public.cc_studio_payments','SELECT');
 assert not has_table_privilege('anon','public.cc_studio_payments','INSERT');
 assert not has_function_privilege('anon','public.cc_studio_report(date,integer,boolean)','execute');
 perform set_config('request.jwt.claim.sub',s::text,true);
 begin perform public.cc_studio_report(m,0);raise exception 'report leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_studio_directory('','','','',0);raise exception 'directory leak';exception when insufficient_privilege then null;end;
 begin perform public.cc_studio_confirm(s,'7','month','Physics',null,'123456');raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform public.cc_teacher_apply_cv('English','CBSE',array[7],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert (public.cc_studio_directory('STUDIOT','teacher','review','',0)->>'total')::int=1;
 perform public.cc_review_teacher(t,(select submitted_at from public.cc_teacher_applications where user_id=t));
 perform public.cc_studio_confirm(t,'teacher','teacher',null,null,'987654321001');
 perform public.cc_studio_confirm(s,'7','month','Physics',null,'abc123456789');
 select expires_at into expiry from public.cc_memberships where user_id=s;
 begin perform public.cc_studio_confirm(s,'7','month','Physics',expiry,' ABC123456789 ');
  raise exception 'duplicate';exception when unique_violation then null;end;
 assert (select expires_at=expiry from public.cc_memberships where user_id=s);
 perform public.cc_studio_confirm(s,'7','year','Physics',expiry,'987654321002');
 assert (public.cc_studio_directory('studio7','student','active','7',0)->>'total')::int=1;
 assert (public.cc_studio_directory('admin69','','','',0)->>'total')::int=0;
 assert jsonb_array_length(public.cc_studio_directory('studio7','','','',0)->'people')=0;
 assert jsonb_array_length(public.cc_studio_directory('studio7','','','',0,true)->'people')=1;
 assert jsonb_array_length(public.cc_studio_report(m,0)->'receipts')=0;
 report:=public.cc_studio_report(m,0,true);
 assert (report#>>'{trends,5,gross}')::int=2097;
 assert (report#>>'{trends,5,renewals}')::int=1;
 assert jsonb_array_length(report->'receipts')=3;
 assert not (report->'receipts'->0 ? 'reference_digest');
 assert jsonb_array_length(public.cc_studio_report(m,20,true)->'receipts')=0;
end $$;
rollback;
