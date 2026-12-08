begin;
-- Additive endpoint changes; existing worksheets, IDs and counters stay intact.
create or replace function public.cc_publish_worksheet(paper jsonb) returns uuid
language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid(); item jsonb; opt jsonb; token uuid;
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Verified account required'; end if;
 if public.cc_membership_status() not in ('admin','active') then raise exception 'Membership required' using errcode='42501';end if;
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
create or replace function public.cc_list_shared_worksheets() returns table(id uuid,title text,created_at timestamptz,expires_at timestamptz,revoked_at timestamptz,view_count bigint)
language sql stable security definer set search_path='' as $$
 select w.id,w.paper->>'title',w.created_at,w.expires_at,w.revoked_at,w.view_count from public.cc_shared_worksheets w where w.owner_id=auth.uid() and public.cc_membership_status() in ('admin','active') order by w.created_at desc
$$;
create or replace function public.cc_read_worksheet(share_id uuid) returns jsonb
language sql stable security definer set search_path='' as $fn$
 select w.paper from public.cc_shared_worksheets w where w.id=share_id and w.revoked_at is null and w.expires_at>now() and public.cc_membership_status() in ('admin','active')
$fn$;
create or replace function public.cc_read_worksheet_v2(share_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare payload jsonb;
begin
 if public.cc_membership_status() not in ('admin','active') then raise exception 'Membership required' using errcode='42501';end if;
 update public.cc_shared_worksheets w set view_count=w.view_count+1 where w.id=share_id and w.revoked_at is null and w.expires_at>now() returning w.paper into payload;
 return payload;
end $fn$;
revoke all on function public.cc_read_worksheet(uuid),public.cc_read_worksheet_v2(uuid) from public,anon,authenticated;
grant execute on function public.cc_read_worksheet(uuid),public.cc_read_worksheet_v2(uuid) to authenticated;
commit;
