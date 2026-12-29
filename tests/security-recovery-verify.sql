\set ON_ERROR_STOP on
-- Runs on the snapshot source before backup and on the restored destination.
-- Assertions exercise the actual restored functions and permissions.
begin;
do $$ begin
 assert (select count(*) from auth.users)=4;
 assert (select count(*) from public.cc_classrooms)=1;
 assert (select count(*) from public.cc_class_members)=1;
 assert (select count(*) from storage.objects)=2;
 assert (select sum(used) from public.cc_ai_global_daily)=2;
 assert (select sum(used) from public.cc_ai_daily)=2;
 assert (select relrowsecurity from pg_class where oid='public.cc_classrooms'::regclass);
 assert (select relrowsecurity from pg_class where oid='storage.objects'::regclass);
 assert (select relrowsecurity from pg_class where oid='public.cc_security_audit'::regclass);
 assert not has_table_privilege('authenticated','public.cc_security_audit','SELECT');
 assert not has_table_privilege('anon','public.cc_ai_global_daily','SELECT');
 assert not has_function_privilege('authenticated','public.cc_ai_reserve_request(uuid,integer)','EXECUTE');
 assert has_function_privilege('service_role','public.cc_ai_reserve_request(uuid,integer)','EXECUTE');
 assert not has_function_privilege('authenticated','public.cc_security_prune()','EXECUTE');
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 assert public.cc_workspace_role()='teacher';
 assert public.cc_owns_class('20000000-0000-4000-8000-000000000001');
 assert (select count(*) from public.cc_classrooms)=1;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 assert public.cc_workspace_role()='denied';
 assert not public.cc_in_class('20000000-0000-4000-8000-000000000001');
 assert not exists(select from public.cc_classrooms);
 begin
   perform public.cc_security_audit_report();
   raise exception 'Revoked member read audit report';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
 assert public.cc_workspace_role()='revision_student';
 assert not exists(select from public.cc_classrooms);
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 assert public.cc_workspace_role()='admin';
 assert exists(select from public.cc_security_audit_report() where event='membership_revoked'
    and actor_id=auth.uid() and subject_id='10000000-0000-4000-8000-000000000003');
end $$;
-- A restored sequence and trigger must be able to record a new revocation.
do $$ declare last_id bigint; begin
 select max(event_id) into last_id from public.cc_security_audit_report();
 perform public.cc_revoke_paid('10000000-0000-4000-8000-000000000004');
 assert exists(select from public.cc_security_audit_report() where event='membership_revoked'
   and event_id>last_id and actor_id=auth.uid()
   and subject_id='10000000-0000-4000-8000-000000000004');
end $$;
reset role;
rollback;
select 'PASS: snapshot data, RLS, grants, roles, revocation, quota, audit and sequence';
