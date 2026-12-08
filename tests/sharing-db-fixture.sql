\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now(),null),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',now(),null);
\ir ../supabase/worksheet-sharing.sql
\ir ../supabase/worksheet-sharing-step2.sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select public.cc_publish_worksheet_v2('{"title":"Security test","subtitle":"Class 8","meta":["Time","Marks","Questions"],"questions":[{"prompt":"Question","marks":"1","section":"","options":["A","B"]}]}'::jsonb,1) as share_id \gset
select set_config('test.share_id',:'share_id',true);
do $$ begin
 if (select count(*) from public.cc_list_shared_worksheets())<>1 then raise exception 'Owner list failed'; end if;
 begin perform public.cc_publish_worksheet_v2('{"title":"Test","subtitle":"Class 8","meta":["a","b","c"],"questions":[{"prompt":"Q","marks":"1","section":"","options":[],"answer":"Secret"}]}'::jsonb,1); raise exception 'Unexpected acceptance'; exception when others then if sqlerrm <> 'Invalid question fields' then raise; end if; end;
 end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 if exists(select 1 from public.cc_list_shared_worksheets()) then raise exception 'Account isolation failed'; end if;
 if public.cc_revoke_worksheet(current_setting('test.share_id')::uuid) then raise exception 'Cross-account revoke allowed'; end if;
 if has_table_privilege(current_user,'public.cc_shared_worksheets','SELECT') then raise exception 'Direct table access'; end if;
 end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ declare p jsonb; begin
 if has_function_privilege(current_user,'public.cc_list_shared_worksheets()','EXECUTE') then raise exception 'Anonymous list allowed'; end if;
 if has_function_privilege(current_user,'public.cc_revoke_worksheet(uuid)','EXECUTE') then raise exception 'Anonymous revoke allowed'; end if;
 p:=public.cc_read_worksheet_v2(current_setting('test.share_id')::uuid);
 if p is null or p->>'title'<>'Security test' or p->'questions'->0 ? 'answer' then raise exception 'Public payload invalid'; end if;
 end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $$ begin
 if (select view_count from public.cc_list_shared_worksheets())<>1 then raise exception 'View count failed'; end if;
 if not public.cc_revoke_worksheet(current_setting('test.share_id')::uuid) then raise exception 'Owner revoke failed'; end if;
 end $$;
reset role;
set local role anon;
do $$ begin
 if public.cc_read_worksheet_v2(current_setting('test.share_id')::uuid) is not null or public.cc_read_worksheet(current_setting('test.share_id')::uuid) is not null then raise exception 'Revoked link readable'; end if;
 end $$;
reset role;
rollback;
