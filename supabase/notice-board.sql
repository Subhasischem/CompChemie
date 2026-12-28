create table public.cc_notices(
 id uuid primary key default gen_random_uuid(),
 audience text not null check(audience in ('public','teacher','6','7','8','9','10','11','12')),
 title text not null check(length(btrim(title)) between 1 and 100),
 body text not null check(length(btrim(body)) between 1 and 1500),
 posted_at timestamptz not null default now(),
 expires_at timestamptz check(expires_at>posted_at),
 withdrawn_at timestamptz,
 posted_by uuid references auth.users(id) on delete set null
);
alter table public.cc_notices enable row level security;
revoke all on public.cc_notices from public,anon,authenticated;
create index cc_live_notices on public.cc_notices(posted_at desc) where withdrawn_at is null;

create function public.cc_visible_notices()
returns table(id uuid,audience text,title text,body text,posted_at timestamptz,expires_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=false;track text;
begin
 if auth.uid() is not null then
  admin:=public.cc_membership_admin() is true;
  if public.cc_membership_status()='active' then track:=public.cc_paid_track();end if;
 end if;
 return query select n.id,n.audience,n.title,n.body,n.posted_at,n.expires_at
 from public.cc_notices n where n.withdrawn_at is null and (n.expires_at is null or n.expires_at>now())
 and (admin or n.audience='public' or n.audience=track)
 order by n.posted_at desc,n.id;
end $$;
revoke all on function public.cc_visible_notices() from public;
grant execute on function public.cc_visible_notices() to anon,authenticated;

create function public.cc_post_notice(p_audience text,p_title text,p_body text,p_expiry timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 insert into public.cc_notices(audience,title,body,expires_at,posted_by)
 values(p_audience,btrim(p_title),btrim(p_body),p_expiry,auth.uid());
end $$;
create function public.cc_withdraw_notice(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege;end if;
 update public.cc_notices set withdrawn_at=now() where id=p_id and withdrawn_at is null;
 if not found then raise exception 'Notice no longer available';end if;
end $$;
revoke all on function public.cc_post_notice(text,text,text,timestamptz),public.cc_withdraw_notice(uuid) from public,anon;
grant execute on function public.cc_post_notice(text,text,text,timestamptz),public.cc_withdraw_notice(uuid) to authenticated;
