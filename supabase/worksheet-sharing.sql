begin;
-- Independent feature: no changes to existing tables, accounts or learning data.
create table if not exists public.cc_shared_worksheets (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 paper jsonb not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '30 days'),
 revoked_at timestamptz
);
create index if not exists cc_shared_worksheets_owner_idx on public.cc_shared_worksheets(owner_id,created_at);
alter table public.cc_shared_worksheets enable row level security;
revoke all on public.cc_shared_worksheets from public,anon,authenticated;
create or replace function public.cc_publish_worksheet(paper jsonb) returns uuid
language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid(); item jsonb; opt jsonb; token uuid;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Verified account required'; end if;
 if paper is null or jsonb_typeof(paper) is distinct from 'object' or octet_length(paper::text)>200000 then raise exception 'Invalid worksheet'; end if;
 if (paper - array['title','subtitle','meta','questions']) <> '{}'::jsonb or jsonb_typeof(paper->'title') is distinct from 'string' or jsonb_typeof(paper->'subtitle') is distinct from 'string' or jsonb_typeof(paper->'meta') is distinct from 'array' or jsonb_typeof(paper->'questions') is distinct from 'array' then raise exception 'Invalid worksheet fields'; end if;
 if length(paper->>'title') not between 1 and 200 or length(paper->>'subtitle')>300 or jsonb_array_length(paper->'meta')<>3 or jsonb_array_length(paper->'questions') not between 1 and 100 then raise exception 'Invalid worksheet size'; end if;
 for opt in select value from jsonb_array_elements(paper->'meta') loop
 if jsonb_typeof(opt)<>'string' or length(opt#>>'{}')>200 then raise exception 'Invalid metadata'; end if;
 end loop;
 for item in select value from jsonb_array_elements(paper->'questions') loop
 if jsonb_typeof(item)<>'object' then raise exception 'Invalid question'; end if;
 if (item - array['prompt','marks','options','section']) <> '{}'::jsonb or jsonb_typeof(item->'prompt') is distinct from 'string' or jsonb_typeof(item->'marks') is distinct from 'string' or jsonb_typeof(item->'section') is distinct from 'string' or jsonb_typeof(item->'options') is distinct from 'array' then raise exception 'Invalid question fields'; end if;
 if length(item->>'prompt') not between 1 and 12000 or length(item->>'marks')>30 or length(item->>'section')>200 or jsonb_array_length(item->'options')>10 then raise exception 'Invalid question size'; end if;
 for opt in select value from jsonb_array_elements(item->'options') loop
 if jsonb_typeof(opt)<>'string' or length(opt#>>'{}')>4000 then raise exception 'Invalid option'; end if;
 end loop;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,17081));
 if (select count(*) from public.cc_shared_worksheets w where w.owner_id=uid and w.created_at>now()-interval '24 hours')>=20 then raise exception 'Daily publishing limit reached'; end if;
 if (select count(*) from public.cc_shared_worksheets w where w.owner_id=uid)>=1000 then raise exception 'Account publishing limit reached'; end if;
 insert into public.cc_shared_worksheets(owner_id,paper) values(uid,paper) returning id into token;
 return token;
end $fn$;
create or replace function public.cc_read_worksheet(share_id uuid) returns jsonb
language sql stable security definer set search_path='' as $fn$
 select w.paper from public.cc_shared_worksheets w where w.id=share_id and w.revoked_at is null and w.expires_at>now()
$fn$;
create or replace function public.cc_revoke_worksheet(share_id uuid) returns boolean
language plpgsql security definer set search_path='' as $fn$
begin
 update public.cc_shared_worksheets set revoked_at=now() where id=share_id and owner_id=auth.uid() and revoked_at is null;
 return found;
end $fn$;
revoke all on function public.cc_publish_worksheet(jsonb),public.cc_read_worksheet(uuid),public.cc_revoke_worksheet(uuid) from public,anon,authenticated;
grant execute on function public.cc_publish_worksheet(jsonb),public.cc_revoke_worksheet(uuid) to authenticated;
grant execute on function public.cc_read_worksheet(uuid) to anon,authenticated;
commit;
