# Phase 16 — Classroom Studio setup
1. Open the existing Supabase project SQL Editor and run the entire phase16.sql file. Do not delete previous tables.
2. In Authentication > Users, identify your own verified teacher account UUID.
3. In SQL Editor run: insert into public.cc_teachers(user_id) values ('YOUR_AUTH_USER_UUID') on conflict do nothing; Replace placeholder with actual UUID. Never grant student accounts teacher rights unless intentionally approved.
4. Sign in via account.html and open classroom.html. Create a classroom and copy the private invitation. Test with a separate verified student account. Check that another student cannot see peers' answers or invitations, and that a non-teacher cannot create a classroom.
5. Test due dates, leave/remove (deletes class-specific submissions), and signed-out access. Use test accounts before onboarding children. Review school consent, privacy and retention requirements.
Scope: written assignments, final one-time submission, roster UUIDs, submission progress only. No grades, feedback, roster names, automatic practice score sync or invite rotation yet. No student cloud backups exposed to teachers. SQL and browser verification required.