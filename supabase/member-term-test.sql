begin;
do $$
declare learner uuid:=gen_random_uuid();other_id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values(learner,now(),'{"cc_portal":"student"}'),(other_id,now(),'{"cc_portal":"student"}');
 insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values(learner,true,'10',now()+interval '7 days');
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 if public.cc_my_term() is not null then raise exception 'other account';end if;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 if (public.cc_my_term()->>'seconds_left')::int is distinct from 604800 then raise exception 'seven days';end if;
 update public.cc_memberships set expires_at=now()-interval '1 day' where user_id=learner;
 if (public.cc_my_term()->>'seconds_left')::int is distinct from -86400 then raise exception 'expired';end if;
 update public.cc_memberships set approved=false where user_id=learner;
 if public.cc_my_term() is not null then raise exception 'revoked';end if;
 if has_function_privilege('anon','public.cc_my_term()','execute') then raise exception 'anonymous';end if;
end $$;
select 'passed' as tests;
rollback;
