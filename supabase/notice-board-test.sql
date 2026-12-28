-- Transactional test with synthetic accounts. Run after notice-board.sql.
begin;
do $$
declare a uuid:=gen_random_uuid();t uuid:=gen_random_uuid();s uuid:=gen_random_uuid();other_id uuid:=gen_random_uuid();slot timestamptz:=now()+interval '1 day';lid uuid;tag text;ids uuid[];
begin
insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(t,now(),'{"cc_portal":"teacher"}'),(s,now(),'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}'),(a,now(),'{}');
insert into public.cc_traffic_admins(user_id) values(a);
perform set_config('request.jwt.claim.sub',t::text,true);
perform public.cc_teacher_apply_cv('Math','CBSE',array[10],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values(t,true,'teacher',slot+interval '2 days'),(s,true,'10',slot+interval '2 days'),(other_id,true,'10',slot+interval '2 days');
perform set_config('request.jwt.claim.sub',a::text,true);
foreach tag in array array['public','teacher','10','11'] loop
 perform public.cc_post_notice(tag,'Demo','Test',null);
end loop;
insert into public.cc_notices(audience,title,body,posted_at,expires_at,posted_by) values('public','Expired','Test',now()-interval '2 days',now()-interval '1 day',a);
select array_agg(id) into ids from public.cc_notices where posted_by=a;
if (select count(*) from public.cc_visible_notices() where id=any(ids))<>4 then raise exception 'admin';end if;
select id into lid from public.cc_visible_notices() where id=any(ids) and audience='public';
perform set_config('request.jwt.claim.sub','',true);
if (select array_agg(audience) from public.cc_visible_notices() where id=any(ids)) is distinct from array['public'] then raise exception 'guest';end if;
perform set_config('request.jwt.claim.sub',s::text,true);
if (select array_agg(audience order by audience) from public.cc_visible_notices() where id=any(ids)) is distinct from array['10','public'] then raise exception 'student';end if;
begin perform public.cc_withdraw_notice(lid);raise exception 'withdraw';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub',t::text,true);
if (select array_agg(audience order by audience) from public.cc_visible_notices() where id=any(ids)) is distinct from array['public','teacher'] then raise exception 'teacher';end if;
begin perform public.cc_post_notice('public','test','test',null);raise exception 'post';exception when insufficient_privilege then null;end;
update public.cc_memberships set approved=false where user_id=t;
if (select count(*) from public.cc_visible_notices() where id=any(ids))<>1 then raise exception 'revoked';end if;
perform set_config('request.jwt.claim.sub',a::text,true);
perform public.cc_withdraw_notice(lid);
if exists(select from public.cc_visible_notices() where id=lid) then raise exception 'withdrawal';end if;
end $$;
select 'passed' as tests;
rollback;
