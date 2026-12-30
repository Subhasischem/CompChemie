\set ON_ERROR_STOP on
-- Isolated local fixture only. Rehearse the same transaction without committing it.
select :'HOST' = '127.0.0.1' and :'PORT' = '54322' as local_target \gset
\if :local_target
\else
  select 1/0 as refused_nonlocal_target;
\endif
\ir classroom-release-trial.sql
do $verify$
begin
 if to_regclass('public.cc_class_attendance') is not null or to_regprocedure('public.cc_classroom_active()') is not null
 or exists(select from pg_attribute where attrelid='public.cc_assignments'::regclass and attname='opens_at' and not attisdropped)
 or (select count(*) from public.cc_assignments)<>1
 or exists(select from test_saved_functions f where pg_get_functiondef(f.oid) is distinct from f.definition)
 or exists(select from test_saved_policies p where not exists(select from pg_policies q where to_jsonb(q)=p.definition))
 then raise exception 'Rollback did not preserve the fixture';end if;
end $verify$;
