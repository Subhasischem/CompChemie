begin;
alter table public.cc_shared_worksheets add column if not exists view_count bigint not null default 0;
create or replace function public.cc_publish_worksheet_v2(paper jsonb, days integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare token uuid;
begin
 if days is null or days not in (1,7,30,90) then raise exception 'Invalid expiry'; end if;
 token := public.cc_publish_worksheet(paper);
 update public.cc_shared_worksheets w set expires_at=w.created_at+make_interval(days=>days) where w.id=token and w.owner_id=auth.uid();
 return token;
end $$;
create or replace function public.cc_list_shared_worksheets() returns table(id uuid,title text,created_at timestamptz,expires_at timestamptz,revoked_at timestamptz,view_count bigint)
language sql stable security definer set search_path='' as $$
 select w.id,w.paper->>'title',w.created_at,w.expires_at,w.revoked_at,w.view_count from public.cc_shared_worksheets w where w.owner_id=auth.uid() order by w.created_at desc
$$;
create or replace function public.cc_read_worksheet_v2(share_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare payload jsonb;
begin
 update public.cc_shared_worksheets w set view_count=w.view_count+1 where w.id=share_id and w.revoked_at is null and w.expires_at>now() returning w.paper into payload;
 return payload;
end $$;
revoke all on function public.cc_publish_worksheet_v2(jsonb,integer),public.cc_list_shared_worksheets(),public.cc_read_worksheet_v2(uuid) from public,anon,authenticated;
grant execute on function public.cc_publish_worksheet_v2(jsonb,integer),public.cc_list_shared_worksheets() to authenticated;
grant execute on function public.cc_read_worksheet_v2(uuid) to anon,authenticated;
commit;
