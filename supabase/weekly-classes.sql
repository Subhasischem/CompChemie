begin;
create table public.cc_class_whatsapp (
 user_id uuid primary key references auth.users(id) on delete cascade,
 digits text not null check (digits ~ '^[1-9][0-9]{7,14}$'),
 consented_at timestamptz not null default now()
);
alter table public.cc_class_whatsapp enable row level security;
revoke all on public.cc_class_whatsapp from public, anon, authenticated;

create function public.cc_my_whatsapp() returns text
language sql stable security definer set search_path='' as $fn$
 select digits from public.cc_class_whatsapp where user_id=auth.uid()
 and public.cc_membership_status()<>'unverified'
$fn$;

create function public.cc_set_whatsapp(p_number text,p_consent boolean) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 if p_number is null then
  delete from public.cc_class_whatsapp where user_id=auth.uid();
  return;
 end if;
 if p_consent is not true or public.cc_membership_status() in ('unverified','revoked') then
  raise insufficient_privilege;
 end if;
 insert into public.cc_class_whatsapp(user_id,digits) values(auth.uid(),p_number)
 on conflict(user_id) do update set digits=excluded.digits,consented_at=now();
end
$fn$;

create function public.cc_class_recipients(p_class text)
returns table(user_id uuid,email text,digits text)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 return query select w.user_id,u.email::text,w.digits
 from public.cc_class_whatsapp w join public.cc_memberships m on m.user_id=w.user_id
 join auth.users u on u.id=w.user_id
 where p_class in ('6','7','8','9','10','11','12') and m.paid_track=p_class
 and m.approved and (m.expires_at is null or m.expires_at>now())
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
 order by u.email;
end
$fn$;
revoke all on function public.cc_my_whatsapp(),public.cc_set_whatsapp(text,boolean),public.cc_class_recipients(text) from public,anon,authenticated;
grant execute on function public.cc_my_whatsapp(),public.cc_set_whatsapp(text,boolean),public.cc_class_recipients(text) to authenticated;
commit;
