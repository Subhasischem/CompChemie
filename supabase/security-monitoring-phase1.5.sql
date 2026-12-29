-- Phase 1.5: minimal security audit and incident review.
-- Apply after traffic-analytics, paid-access and phase14 migrations.
begin;
create table if not exists public.cc_security_audit (
 event_id bigint generated always as identity primary key,
 logged_at timestamptz not null default clock_timestamp(),
 event text not null check(event in ('membership_granted','membership_revoked','membership_changed','membership_deleted','admin_granted','admin_revoked')),
 actor_id uuid,
 subject_id uuid not null
);
create index if not exists cc_security_audit_time on public.cc_security_audit(logged_at desc,event_id desc);
alter table public.cc_security_audit enable row level security;
-- No direct client or service-role table access; only restricted functions.
revoke all on public.cc_security_audit from public,anon,authenticated,service_role;
revoke all on sequence public.cc_security_audit_event_id_seq from public,anon,authenticated,service_role;

create or replace function public.cc_audit_security_change() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare kind text; target uuid;
begin
 if tg_table_schema<>'public' then raise exception 'Unexpected audit source'; end if;
 if tg_table_name='cc_memberships' then
   if tg_op='UPDATE' then
     if row(old.user_id,old.approved,old.expires_at,old.paid_track) is not distinct from row(new.user_id,new.approved,new.expires_at,new.paid_track) then return new; end if;
     if old.user_id is distinct from new.user_id then
       insert into public.cc_security_audit(event,actor_id,subject_id) values('membership_deleted',auth.uid(),old.user_id);
       kind:=case when new.approved then 'membership_granted' else 'membership_changed' end;
     elsif old.approved is distinct from new.approved then
       kind:=case when new.approved then 'membership_granted' else 'membership_revoked' end;
     else kind:='membership_changed';
     end if;
     target:=new.user_id;
   elsif tg_op='INSERT' then
     kind:=case when new.approved then 'membership_granted' else 'membership_changed' end;
     target:=new.user_id;
   else kind:='membership_deleted'; target:=old.user_id;
   end if;
 elsif tg_table_name='cc_traffic_admins' then
   if tg_op='UPDATE' then
     if old.user_id is not distinct from new.user_id then return new; end if;
     insert into public.cc_security_audit(event,actor_id,subject_id) values('admin_revoked',auth.uid(),old.user_id);
     kind:='admin_granted'; target:=new.user_id;
   elsif tg_op='INSERT' then kind:='admin_granted'; target:=new.user_id;
   else kind:='admin_revoked'; target:=old.user_id;
   end if;
 else raise exception 'Unexpected audit source';
 end if;
 insert into public.cc_security_audit(event,actor_id,subject_id) values(kind,auth.uid(),target);
 if tg_op='DELETE' then return old; end if;
 return new;
end $fn$;
revoke all on function public.cc_audit_security_change() from public,anon,authenticated,service_role;
drop trigger if exists cc_security_membership_audit on public.cc_memberships;
create trigger cc_security_membership_audit after insert or update or delete on public.cc_memberships
for each row execute function public.cc_audit_security_change();
drop trigger if exists cc_security_admin_audit on public.cc_traffic_admins;
create trigger cc_security_admin_audit after insert or update or delete on public.cc_traffic_admins
for each row execute function public.cc_audit_security_change();

-- A bounded, current-admin-only report; never return emails, tracks, or payloads.
create or replace function public.cc_security_audit_report(p_days integer default 7,p_offset integer default 0)
returns table(event_id bigint,logged_at timestamptz,event text,actor_id uuid,subject_id uuid)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 if p_days is null or p_days not between 1 and 30 or p_offset is null or p_offset not between 0 and 10000 then raise exception 'Invalid audit range' using errcode='22023'; end if;
 return query select a.event_id,a.logged_at,a.event,a.actor_id,a.subject_id
 from public.cc_security_audit a where a.logged_at>=statement_timestamp()-make_interval(days=>p_days)
 order by a.logged_at desc,a.event_id desc limit 100 offset p_offset;
end $fn$;

-- Counts are review signals, not proof of abuse. No AI account IDs exposed.
create or replace function public.cc_security_review()
returns table(signal text,observed bigint,threshold bigint,period text,attention boolean)
language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.cc_membership_admin() is not true then raise insufficient_privilege; end if;
 return query
 with metrics as (
   select 'membership_changes'::text as code,count(*) as n,20::bigint as lim,'15 minutes'::text as span
   from public.cc_security_audit a where a.event like 'membership_%' and a.logged_at>=statement_timestamp()-interval '15 minutes'
   union all
   select 'administrator_changes',count(*),1::bigint,'24 hours'
   from public.cc_security_audit a where a.event in ('admin_granted','admin_revoked') and a.logged_at>=statement_timestamp()-interval '24 hours'
   union all
   select 'ai_accounts_near_quota',count(*),5::bigint,'UTC day'
   from public.cc_ai_daily q where q.day=(now() at time zone 'UTC')::date and q.used>=8
   union all
   select 'ai_requests_reserved',coalesce(sum(q.used),0)::bigint,50::bigint,'UTC day'
   from public.cc_ai_daily q where q.day=(now() at time zone 'UTC')::date
 )
 select m.code,m.n,m.lim,m.span,m.n>=m.lim from metrics m;
end $fn$;

-- Only a trusted scheduled maintenance caller can prune. Fixed retention,
-- no arbitrary cutoff, and the report excludes old rows even before cleanup.
create or replace function public.cc_security_prune() returns bigint
language plpgsql security definer set search_path='' as $fn$
declare removed bigint;
begin
 delete from public.cc_security_audit where logged_at<statement_timestamp()-interval '30 days';
 get diagnostics removed=row_count;
 return removed;
end $fn$;
revoke all on function public.cc_security_audit_report(integer,integer),public.cc_security_review(),public.cc_security_prune() from public,anon,authenticated,service_role;
grant execute on function public.cc_security_audit_report(integer,integer),public.cc_security_review() to authenticated;
grant execute on function public.cc_security_prune() to service_role;
commit;
