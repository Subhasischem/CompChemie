\set ON_ERROR_STOP on
do $fn$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $fn$;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),null),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',now(),null);
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/traffic-reach.sql
\ir ../supabase/traffic-reach.sql
begin;
insert into public.cc_reach_daily values ((now() at time zone 'UTC')::date-90,'first_month','none',1);
insert into public.cc_traffic_admins values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
set local role anon;
do $$ begin
 if has_function_privilege(current_user,'public.cc_reach_report()','EXECUTE') or has_table_privilege(current_user,'public.cc_reach_daily','SELECT,INSERT,UPDATE,DELETE') then raise exception 'reach exposed';end if;
 if public.cc_reach_record('first_month','tracking-id') or public.cc_reach_record('pending','instagram') or public.cc_reach_record(null,'none') or public.cc_reach_record('other','none') then raise exception 'unsafe payload';end if;
 if not public.cc_reach_record('first_month','facebook') or not public.cc_reach_record('first_month','facebook') or not public.cc_reach_record('return_day','none') then raise exception 'reach rejected';end if;
 if not public.cc_traffic_record('android_browser','worksheet','page_view') then raise exception 'valid event rejected'; end if;
 if not public.cc_traffic_record('android_browser','worksheet','worksheet_generated') then raise exception 'valid generation rejected'; end if;
 if public.cc_traffic_record('web','home','worksheet_generated') or public.cc_traffic_record('invalid','home','page_view') or public.cc_traffic_record(null,'home','page_view') then raise exception 'invalid event accepted'; end if;
 if has_function_privilege(current_user,'public.cc_traffic_report(integer)','EXECUTE') or has_table_privilege(current_user,'public.cc_traffic_daily','SELECT') then raise exception 'anonymous access'; end if;
 end $$;
reset role;
do $$ begin if (select count(*) from public.cc_reach_daily)<>2 then raise exception 'retention or aggregation failure';end if;end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 if has_table_privilege(current_user,'public.cc_traffic_admins','INSERT') then raise exception 'self enrollment'; end if;
 begin perform public.cc_reach_report();raise exception 'unexpected reach access';exception when insufficient_privilege then null;end;
 begin perform public.cc_traffic_report(30);raise exception 'unexpected report access';exception when insufficient_privilege then null;end;
 end $$;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $$ begin
 if (select sum(total) from public.cc_reach_report()) is distinct from 3::numeric then raise exception 'reach mismatch';end if;
 if (select sum(total) from public.cc_traffic_report(1)) is distinct from 2::numeric then raise exception 'count mismatch';end if;
 if (select count(*) from public.cc_traffic_report(30))<>2 then raise exception 'unexpected rows';end if;
 end $$;
reset role;
rollback;
