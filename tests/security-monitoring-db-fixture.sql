\set ON_ERROR_STOP on
-- Fresh disposable PostgreSQL database. Never load into Supabase production.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated,service_role;
grant execute on function auth.uid() to anon,authenticated,service_role;
create schema storage;
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
create table public.cc_booster_2027(paper_id text,items jsonb default '[]');
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/secure-access-phase1.sql
\ir ../supabase/paid-access.sql
\ir ../supabase/phase14.sql
\ir ../supabase/security-monitoring-phase1.5.sql
\ir ../supabase/security-monitoring-phase1.5.sql

begin;
insert into auth.users(id,email,email_confirmed_at)
select ('10000000-0000-4000-8000-00000000000'||n)::uuid,'qa-'||n||'@example.invalid',now() from generate_series(1,9) n;
insert into public.cc_traffic_admins values('10000000-0000-4000-8000-000000000001');
insert into public.cc_memberships(user_id,approved,paid_track,expires_at) values
 ('10000000-0000-4000-8000-000000000002',true,'cb10',now()+interval '1 day');
insert into storage.objects values ('cc-protected-content','worksheet-engine.html'),('cc-protected-content','tracks/cb10/worksheet-engine.html');
insert into public.cc_reviewed_courses(track) values('cb10');
-- Synthetic old row, invisible to the report even before maintenance.
insert into public.cc_security_audit(logged_at,event,subject_id) values(now()-interval '31 days','membership_changed','10000000-0000-4000-8000-000000000002');

set local role anon;
do $$ begin
 assert not has_function_privilege(current_user,'public.cc_security_audit_report(integer,integer)','execute');
 assert not has_function_privilege(current_user,'public.cc_security_review()','execute');
 assert not has_table_privilege(current_user,'public.cc_security_audit','select');
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 assert not has_table_privilege(current_user,'public.cc_security_audit','select,insert,update,delete');
 assert not has_function_privilege(current_user,'public.cc_audit_security_change()','execute');
 assert not has_function_privilege(current_user,'public.cc_security_prune()','execute');
 begin perform public.cc_security_review(); raise exception 'nonadmin review';exception when insufficient_privilege then null;end;
 begin perform public.cc_security_audit_report(); raise exception 'nonadmin audit';exception when insufficient_privilege then null;end;
 begin perform public.cc_revoke_paid(auth.uid()); raise exception 'student revoke';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $qa$
declare student uuid:='10000000-0000-4000-8000-000000000002'; before_count bigint;
begin
 assert not has_table_privilege(current_user,'public.cc_security_audit','select,insert,update,delete');
 assert (select count(*) from public.cc_security_audit_report(30,0))=2;
 assert exists(select from public.cc_security_audit_report() where event='admin_granted' and actor_id is null);
 assert (select attention from public.cc_security_review() where signal='administrator_changes');
 assert not (select attention from public.cc_security_review() where signal='membership_changes');
 select count(*) into before_count from public.cc_security_audit_report();
 perform public.cc_revoke_paid(student);
 assert exists(select from public.cc_security_audit_report() where event='membership_revoked' and actor_id=auth.uid() and subject_id=student);
 assert (select count(*) from public.cc_security_audit_report())=before_count+1;
 -- Rolled-back privilege changes must not leave misleading committed audit rows.
 begin
   perform public.cc_confirm_payment(student,'cb10',false);
   raise exception 'rollback fixture';
 exception when raise_exception then if sqlerrm<>'rollback fixture' then raise;end if;end;
 assert (select count(*) from public.cc_security_audit_report())=before_count+1;
 perform public.cc_confirm_payment(student,'cb10',false);
 assert exists(select from public.cc_security_audit_report() where event='membership_granted' and actor_id=auth.uid() and subject_id=student);
 begin perform public.cc_security_audit_report(31,0);raise exception 'range accepted';exception when invalid_parameter_value then null;end;
 begin perform public.cc_security_audit_report(7,-1);raise exception 'offset accepted';exception when invalid_parameter_value then null;end;
end $qa$;
reset role;
select set_config('request.jwt.claim.sub','',true);
do $$ declare n bigint;begin
 select count(*) into n from public.cc_security_audit;
 update public.cc_memberships set updated_at=clock_timestamp() where user_id='10000000-0000-4000-8000-000000000002';
 assert (select count(*) from public.cc_security_audit)=n;
 for i in 1..20 loop
  update public.cc_memberships set expires_at=expires_at+interval '1 second' where user_id='10000000-0000-4000-8000-000000000002';
 end loop;
 insert into public.cc_traffic_admins values('10000000-0000-4000-8000-000000000003');
 delete from public.cc_traffic_admins where user_id='10000000-0000-4000-8000-000000000003';
end $$;
set local role service_role;
do $$ begin
 assert not has_table_privilege(current_user,'public.cc_security_audit','select,insert,update,delete');
 assert not has_function_privilege(current_user,'public.cc_security_audit_report(integer,integer)','execute');
 assert public.cc_security_prune()=1;
 assert public.cc_security_prune()=0;
 for n in 4..9 loop
  for i in 1..9 loop
   assert public.cc_ai_take_quota(('10000000-0000-4000-8000-00000000000'||n)::uuid);
  end loop;
 end loop;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 assert (select attention from public.cc_security_review() where signal='membership_changes');
 assert (select observed from public.cc_security_review() where signal='administrator_changes')=3;
 assert (select observed from public.cc_security_review() where signal='ai_accounts_near_quota')=6;
 assert (select observed from public.cc_security_review() where signal='ai_requests_reserved')=54;
 assert not exists(select from public.cc_security_review() where not attention);
 assert exists(select from public.cc_security_audit_report() where event='admin_revoked' and actor_id is null);
end $$;
reset role;
update auth.users set banned_until=now()+interval '1 day' where id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 begin perform public.cc_security_review();raise exception 'banned admin review';exception when insufficient_privilege then null;end;
 begin perform public.cc_security_audit_report();raise exception 'banned admin audit';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
select 'PASS: restricted audit records, incident signals and retention' as result;
