-- Phase 1.2: apply after paid-access, class-access, study-offers and teacher-membership.
-- Read-only access decision. Never uses caller-supplied role, class or user id.
begin;
create or replace function public.cc_workspace_role() returns text
language plpgsql stable security definer set search_path='' as $fn$
declare membership text := public.cc_membership_status();
        track text;
begin
 if membership='admin' then return 'admin'; end if;
 if membership is distinct from 'active' then return 'denied'; end if;
 track := public.cc_paid_track();
 if track='teacher' then return 'teacher'; end if;
 if track is null or track !~ '^([6-9]|1[012])$' then return 'denied'; end if;
 if (track=any(public.cc_open_courses())) is true then return 'reviewed_student'; end if;
 return 'revision_student';
end
$fn$;
revoke all on function public.cc_workspace_role() from public,anon,authenticated;
grant execute on function public.cc_workspace_role() to authenticated;
commit;
