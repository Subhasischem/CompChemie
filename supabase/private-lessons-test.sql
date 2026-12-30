-- Transactional test with synthetic accounts. Run after private-lessons.sql.
begin;
do $$
declare a uuid:=gen_random_uuid();t uuid:=gen_random_uuid();s uuid:=gen_random_uuid();other_id uuid:=gen_random_uuid();slot timestamptz:=now()+interval '1 day';lid uuid;
begin
insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(t,now(),'{"cc_portal":"teacher"}'),(s,now(),'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}'),(a,now(),'{}');
insert into public.cc_traffic_admins(user_id) values(a);
perform set_config('request.jwt.claim.sub',t::text,true);
perform public.cc_teacher_apply_cv('Mathematics, English','CBSE',array[10],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values(t,true,'teacher',slot+interval '2 days'),(s,true,'10',slot+interval '2 days'),(other_id,true,'10',slot+interval '2 days');
begin perform public.cc_assign_lesson(t,s,10,'test',slot,60,'');raise exception 'teacher assigned';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub',a::text,true);
if not exists(select from public.cc_lesson_choices(10) where person=t and description='Mathematics, English') then raise exception 'missing';end if;
begin perform public.cc_assign_lesson(t,s,9,'test',slot,60,'');raise exception 'wrong grade';exception when raise_exception then if sqlerrm not like 'Both memberships%' then raise;end if;end;
perform public.cc_assign_lesson(t,s,10,'Mathematics · Quadratic equations',slot,60,'https://meet.google.com/abc-defg-hij');
select id into strict lid from public.cc_lessons where teacher=t;
begin perform public.cc_assign_lesson(t,other_id,10,'test',slot+interval '10 minutes',60,'');raise exception 'conflict';exception when raise_exception then if sqlerrm not like 'Teacher or student%' then raise;end if;end;
perform set_config('request.jwt.claim.sub',other_id::text,true);
if exists(select from public.cc_lesson_schedule()) then raise exception 'leak';end if;
perform set_config('request.jwt.claim.sub',s::text,true);
if not exists(select from public.cc_lesson_schedule() where id=lid and topic='Mathematics · Quadratic equations' and teacher_label='Mathematics, English') then raise exception 'missing student';end if;
begin perform public.cc_cancel_lesson(lid);raise exception 'student cancelled';exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub',t::text,true);
if not exists(select from public.cc_lesson_schedule() where id=lid and topic='Mathematics · Quadratic equations') then raise exception 'missing teacher';end if;
update public.cc_memberships set approved=false where user_id=s;
if exists(select from public.cc_lesson_schedule()) then raise exception 'revoked';end if;
perform set_config('request.jwt.claim.sub',a::text,true);
perform public.cc_cancel_lesson(lid);
if exists(select from public.cc_lesson_schedule() where id=lid) then raise exception 'cancel';end if;
end $$;select 'passed' as tests;
rollback;
