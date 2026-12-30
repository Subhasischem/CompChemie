\set ON_ERROR_STOP on
-- psql reports the actual connection target in these built-in variables.
select :'HOST' = '127.0.0.1' and :'PORT' = '54322' as local_target \gset
\if :local_target
\else
  select 1/0 as refused_nonlocal_target;
\endif
-- Local fresh Supabase only, not a production migration.
do $$ begin
 if inet_server_addr() is null or
    not (inet_server_addr() <<= inet '127.0.0.0/8' or inet_server_addr() <<= inet '172.16.0.0/12')
    or current_database() <> 'postgres' or exists(select from auth.users)
    or to_regclass('public.cc_memberships') is not null
    or exists(select from storage.objects) then
   raise exception 'Requires an empty disposable local Supabase database';
 end if;
end $$;
-- Unrelated historical booster schema is absent from public source; minimal
-- staging-only stub used by the existing integrated fixture.
create table public.cc_booster_2027(paper_id text,items jsonb default '[]');
alter table public.cc_booster_2027 enable row level security;
\ir ../supabase/traffic-analytics.sql
\ir ../supabase/secure-access-phase1.sql
\ir ../supabase/private-content-phase1.sql
\ir ../supabase/paid-access.sql
\ir ../supabase/class-access.sql
\ir ../supabase/study-units.sql
\ir ../supabase/study-offers.sql
\ir ../supabase/weekly-classes.sql
\ir ../supabase/annual-membership.sql
\ir ../supabase/teacher-membership.sql
\ir ../supabase/teacher-application.sql
\ir ../supabase/teacher-portals.sql
\ir ../supabase/phase12.sql
\ir ../supabase/phase14.sql
\ir ../supabase/phase16.sql
\ir ../supabase/phase16_2.sql
\ir ../supabase/phase16_3.sql
\ir ../supabase/phase16_5.sql
\ir ../supabase/phase16_6.sql
\ir ../supabase/phase17_1.sql
\ir ../supabase/ai-global-quota.sql
\ir ../supabase/workspace-role.sql
\ir ../supabase/classroom-privacy-phase1.3.sql
\ir ../supabase/security-monitoring-phase1.5.sql
