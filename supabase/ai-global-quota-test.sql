-- STAGING ONLY: run after ai-global-quota.sql on an isolated test database.
-- All test data are rolled back. Do not run against production.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
        today date:=(now() at time zone 'UTC')::date;
        i integer;
begin
 if exists(select 1 from public.cc_ai_global_daily where day=today)
  then raise exception 'Use a fresh staging database with no quota activity today'; end if;
 insert into auth.users(id,email_confirmed_at) values(a,now()),(b,now());
 if has_function_privilege('anon','public.cc_ai_reserve_request(uuid,integer)','execute')
  or has_function_privilege('authenticated','public.cc_ai_reserve_request(uuid,integer)','execute')
  or not has_function_privilege('service_role','public.cc_ai_reserve_request(uuid,integer)','execute')
  then raise exception 'Invalid quota RPC permissions'; end if;
 if has_table_privilege('anon','public.cc_ai_global_daily','SELECT')
  or has_table_privilege('authenticated','public.cc_ai_global_daily','SELECT')
  or has_table_privilege('authenticated','public.cc_ai_global_daily','INSERT')
  or has_table_privilege('authenticated','public.cc_ai_global_daily','UPDATE')
  then raise exception 'Global meter exposed'; end if;
 for i in 1..10 loop
  if public.cc_ai_reserve_request(a,11) is distinct from 'allowed' then raise exception 'Expected reservation %',i; end if;
 end loop;
 if public.cc_ai_reserve_request(a,11) is distinct from 'user_limit' then raise exception 'Per-user ceiling failed'; end if;
 if (select used from public.cc_ai_global_daily where day=today) is distinct from 10 then raise exception 'Denied request consumed global quota'; end if;
 if public.cc_ai_reserve_request(b,11) is distinct from 'allowed' then raise exception 'Second user should be allowed'; end if;
 if public.cc_ai_reserve_request(b,11) is distinct from 'global_limit' then raise exception 'Global ceiling failed'; end if;
 if (select used from public.cc_ai_daily where user_id=b and day=today) is distinct from 1 then raise exception 'Global denial consumed user quota'; end if;
 begin
  perform public.cc_ai_reserve_request(b,0);
  raise exception 'Invalid limit unexpectedly accepted' using errcode='XX000';
 exception when raise_exception then null;
 end;
end $$;
select 'AI quota staging assertions passed' as result;
rollback;
