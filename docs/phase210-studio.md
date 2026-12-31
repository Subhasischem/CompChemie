# Phase 2.10 — CompChemie Studio

The entry page uses role-specific sign-in and registration links and a comparison of student and teacher plans. The subject plans below replace the original student pricing in this draft. The manifest keeps its original id, start URL and short name. The complete web name is CompChemie Studio. Web cache version 2.10.0 does not change the Android release.

## Workflows to review

1. At phone width switch between Student and Teacher. Check that sign-in and registration lead to the same role, that the role can be changed before typing and that the password is concealed after submission.
2. Apply as a teacher. Select subjects and classes, add devices and contact information, then attach a CV and consent. Try Back and an invalid file. Check that no application is sent before final validation. The form retains entries only while navigating within the current application.
3. Verify a revision-only account sees its own notes and schedule. A full student membership can open progress and Classroom Studio. Teachers have worksheet and classroom shortcuts. Expired or signed-out accounts must not see private dashboard data.
4. Verify the next active or upcoming lesson, additional lessons today in India time, a meeting without a link and a cancelled session. Check that a guest does not see any student names or room links.
5. Open a classroom. The student summary counts released assignments and the student's own submissions. The teacher overview retains its existing grading and attendance controls. Try the assignment jump link with a keyboard.

The browser checks use synthetic accounts and fixtures. Production account data, charges, AI service, database policies and Android packages are untouched. This is a draft for review. Further work includes bilingual interface coverage and usability sessions with students and teachers.

## Weekly subject plans

| Student plan | Price | Classes each week |
| --- | --- | --- |
| One subject, monthly | ₹99 | One in the chosen subject |
| One subject, annual | ₹999 | One in the chosen subject |
| All 10 subjects, monthly | ₹999 | 10, one per subject |

English, Bengali, Mathematics, Physics, Chemistry, Biology, Hindi, History, Geography and Computer are offered for Classes 6–12. The class must already be open for student enrollment. The existing teacher plan stays ₹999 per year.

Students choose a class, term and coverage. The UPI note identifies the purchase. The administrator verifies the actual payment and the reference manually before granting the corresponding term. Use the payment record to avoid confirming a transaction twice. Legacy members retain Chemistry. Single-subject members keep their chosen subject. Existing all-subject members gain Mathematics without a new payment. All expiry dates stay the same. Renewals extend matching coverage only. A new subject or different bundle can be chosen after expiry. There is no automatic renewal or automatic charge.

An administrator books 10 Google Meet sessions per grade each week, one per subject. Classes 6–12 run in seven parallel batches. Monday through Friday, each grade meets at 5–7 PM and 7–9 PM IST. The all-subject plan covers both slots, while a single-subject member attends one slot per week. Each class and subject has at most one such session per week. Prevent overlap within the same grade. Cancel a future session before replacing it. The timetable is not created automatically. A single booking covers every eligible student without individual assignment. Private sessions remain separate. Phone opt-in is optional for students and required for teacher invitations. Refresh the roster and review each WhatsApp draft before sending.

## Coordinated rollout

For the 10-subject release, apply `supabase/mathematics.sql` after the original weekly subjects migration. On an existing installation, run only the new migration. Deploy the updated checkout and Admin Studio together. Refresh open tabs and verify that `cc_subject_catalog()` lists 10 distinct subjects, including Mathematics, for each grade from 6 through 12 before resuming approvals. Book a Mathematics session for each open grade each week.

For the original setup, install `supabase/weekly-subjects.sql` first. Check backup and recovery coverage, rehearse on an isolated copy and coordinate a brief payment and scheduling pause before activation. The migration adds coverage fields and a private weekly timetable, and retires authenticated execution of older grade-only payment and roster functions. Existing sessions and memberships are preserved. Run tests/membership-db-fixture.sql only on the disposable QA database. Verify actual payment notes, approval, class visibility and opt-out with test accounts before enabling payments. If activation fails, pause payments and invitations and fix forward without losing new bookings or paid terms.
