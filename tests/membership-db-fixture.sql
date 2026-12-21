\set ON_ERROR_STOP on
-- Separate disposable database; roles are shared with the earlier fixtures.
create schema auth;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
insert into auth.users(id,email,email_confirmed_at) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin@example.invalid',now()),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','student@example.invalid',now()),('cccccccc-cccc-4ccc-8ccc-cccccccccccc','unverified@example.invalid',null);
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/secure-access-phase1.sql
\ir ../supabase/registration-analytics.sql
begin;
insert into public.cc_traffic_admins values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
set local role anon;
do $fn$ begin if has_function_privilege(current_user,'public.cc_membership_status()','EXECUTE') then raise exception 'anonymous membership access';end if;end $fn$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin
if public.cc_membership_status()<>'pending' then raise exception 'pending status';end if;
if has_table_privilege(current_user,'public.cc_memberships','INSERT') then raise exception 'self approval';end if;
begin perform public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,30);raise exception 'unexpected approval';exception when insufficient_privilege then null;end;
end $fn$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $fn$ begin if public.cc_membership_status()<>'admin' then raise exception 'admin denied';end if;perform public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true,30);end $fn$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin if public.cc_membership_status()<>'active' then raise exception 'active denied';end if;end $fn$;
reset role;
set local role anon;
do $fn$ begin
 if has_function_privilege(current_user,'public.cc_signup_report(integer)','EXECUTE')
    or has_table_privilege(current_user,'public.cc_signup_daily','SELECT') then raise exception 'anonymous read'; end if;
 if public.cc_signup_record('11111111-1111-4111-8111-111111111111','invalid') then raise exception 'invalid event'; end if;
 perform public.cc_signup_record('11111111-1111-4111-8111-111111111111','landing');
 perform public.cc_signup_record('11111111-1111-4111-8111-111111111111','landing');
 perform public.cc_signup_record('11111111-1111-4111-8111-111111111111','success');
end $fn$;
reset role;
set local role authenticated;
do $fn$ begin
 begin perform public.cc_signup_report(1);raise exception 'student report';exception when insufficient_privilege then null;end;
end $fn$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $fn$ begin
 if not (public.cc_signup_report(1) @> '{"visitors":1,"landing":1,"converted":1,"registered":2,"verified":1,"approved":1}'::jsonb) then raise exception 'incorrect report';end if;
end $fn$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
reset role;
update public.cc_memberships set expires_at=now()-interval '1 day' where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local role authenticated;
do $fn$ begin if public.cc_membership_status()<>'expired' then raise exception 'expiry failed';end if;end $fn$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select public.cc_membership_set('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false,null);
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $fn$ begin if public.cc_membership_status()<>'revoked' then raise exception 'revocation failed';end if;end $fn$;
select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
do $fn$ begin if public.cc_membership_status()<>'unverified' then raise exception 'unverified accepted';end if;end $fn$;
reset role;
rollback;
