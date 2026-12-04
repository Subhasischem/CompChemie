-- Read-only assertions; run in Supabase SQL editor after Phase 17.1.
do $qa$
declare t text;
begin
 foreach t in array array['cc_profiles','cc_learning_backup','cc_teachers','cc_classrooms','cc_class_members','cc_assignments','cc_submissions','cc_grades','cc_class_exams','cc_exam_attempts','cc_announcements','cc_notification_reads','cc_ai_daily'] loop
 if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'RLS missing: %',t; end if;
 if has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Anonymous table grant: %',t; end if;
 end loop;
 foreach t in array array['cc_class_exams','cc_exam_attempts','cc_announcements','cc_notification_reads','cc_ai_daily'] loop
 if has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Direct private table grant: %',t; end if;
 end loop;
 if has_column_privilege('authenticated','public.cc_classrooms','join_code','SELECT,INSERT,UPDATE') then raise exception 'Invitation column exposed'; end if;
 if has_function_privilege('authenticated','public.cc_ai_take_quota(uuid)','EXECUTE') then raise exception 'AI quota exposed'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'cc_%' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE')) then raise exception 'Anonymous security definer execution'; end if;
end $qa$;
select 'PASS: database privilege configuration checks' as result;