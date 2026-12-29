-- STAGING ONLY. Requires complete staging migrations including workspace-role.sql.
-- Synthetic database rows (not downloadable storage files); everything rolls back.
begin;
do $$
declare a uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 p uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
begin
 if exists(select from storage.objects where bucket_id='cc-protected-content')
  or exists(select from public.cc_reviewed_courses)
 then raise exception 'Use an isolated staging project with an empty protected bucket and review catalogue'; end if;
 if not exists(select from storage.buckets where id='cc-protected-content' and not public)
 then raise exception 'Apply private storage migration first'; end if;
 if has_function_privilege('anon','public.cc_workspace_role()','EXECUTE')
  or not has_function_privilege('authenticated','public.cc_workspace_role()','EXECUTE')
 then raise exception 'Incorrect workspace role privileges'; end if;
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values
 (a,now(),'{}'),(t,now(),'{"cc_portal":"teacher"}'),(s,now(),'{"cc_portal":"student"}'),
 (p,now(),'{"cc_portal":"teacher"}'),(u,null,'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}');
 insert into public.cc_traffic_admins(user_id) values(a);
 perform set_config('request.jwt.claim.sub',t::text,true);
 perform public.cc_teacher_apply_cv('Chemistry','CBSE',array[10],array['Laptop'],'919000000001','919000000001',true,encode(convert_to('%PDF-1.4 test %%EOF','UTF8'),'base64'));
 update public.cc_teacher_applications set reviewed_at=now() where user_id=t;
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values
 (t,true,'teacher',now()+interval '7 days'),(s,true,'10',now()+interval '7 days'),
 (u,true,'10',now()+interval '7 days'),(other_id,true,'11',now()+interval '7 days');
 perform set_config('request.jwt.claim.sub','',true);
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'guest';end if;
 perform set_config('request.jwt.claim.sub',p::text,true);
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'registration alone';end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'unverified';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.cc_workspace_role() is distinct from 'admin' then raise exception 'admin';end if;
 perform set_config('request.jwt.claim.sub',t::text,true);
 if public.cc_workspace_role() is distinct from 'teacher' then raise exception 'teacher';end if;
 perform set_config('request.jwt.claim.sub',s::text,true);
 if public.cc_workspace_role() is distinct from 'revision_student' then raise exception 'revision student';end if;
 insert into public.cc_reviewed_courses(track) values('10');
 insert into storage.objects(bucket_id,name) values('cc-protected-content','worksheet-engine.html');
 if public.cc_workspace_role() is distinct from 'revision_student' then raise exception 'incomplete inventory';end if;
 insert into storage.objects(bucket_id,name) values('cc-protected-content','classes/10/worksheet-engine.html');
 if public.cc_workspace_role() is distinct from 'reviewed_student' then raise exception 'reviewed student';end if;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if public.cc_workspace_role() is distinct from 'revision_student' then raise exception 'other class';end if;
 perform set_config('request.jwt.claim.sub',s::text,true);
 update public.cc_memberships set expires_at=now()-interval '1 day' where user_id=s;
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'expired';end if;
 update public.cc_memberships set approved=false,expires_at=now()+interval '7 days' where user_id=s;
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'revoked';end if;
 update auth.users set banned_until=now()+interval '1 day' where id=a;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.cc_workspace_role() is distinct from 'denied' then raise exception 'banned admin';end if;
end $$;
select 'workspace role assertions passed' as result;
rollback;
