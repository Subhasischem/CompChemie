-- Read-only inspection, run after phase17_1.sql.
select c.relname as table_name,c.relrowsecurity as rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT') as anon_select,
 has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_table_select
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and c.relname like 'cc_%' order by c.relname;
select has_column_privilege('authenticated','public.cc_classrooms','join_code','SELECT') as invitation_read,
 has_column_privilege('authenticated','public.cc_classrooms','join_code','INSERT') as invitation_write,
 has_function_privilege('authenticated','public.cc_ai_take_quota(uuid)','EXECUTE') as client_ai_quota;
select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'cc_%' order by p.proname;
select tablename,policyname,permissive,roles from pg_policies where schemaname='public' and tablename like 'cc_%' order by tablename,policyname;