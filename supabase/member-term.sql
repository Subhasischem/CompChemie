-- Self-service renewal information only. Never change membership or payment state.
create function public.cc_my_term() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('track',m.paid_track,'expires_at',m.expires_at,
  'seconds_left',case when m.expires_at is not null then ceil(extract(epoch from m.expires_at-now())) end)
 from public.cc_memberships m
 where m.user_id=auth.uid() and m.approved and m.paid_track is not null
 and public.cc_membership_status() in ('active','expired')
$$;
revoke all on function public.cc_my_term() from public,anon;
grant execute on function public.cc_my_term() to authenticated;
