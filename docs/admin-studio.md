# CompChemie Admin Studio

The route remains membership-admin.html. Use the existing verified administrator account. Student and teacher memberships confer no administrator access.

## Release order

1. In a disposable test database, run the existing membership fixture including the Admin Studio migration and rollback-only tests. Exercise the Android acceptance checklist in staging.
2. For a separately approved production release, apply supabase/admin-studio.sql once after weekly-subjects.sql. Keep the current application in place until the database functions exist. No existing grants or membership data are changed by installation.
3. Use the public shell publisher with the updated allowlist. Check the dashboard, teacher review queue, calendar, reports and sign-out with authorized test accounts. Never deploy the SQL test fixture.
4. If a rollback is necessary, restore the prior public shell and retain the ledger. Reconcile any confirmations made on the older interface separately.

## Reporting boundaries

The dashboard uses server-wide counts, independent of the 20-account page. It excludes administrator accounts. A student who is verified but has no membership is pending, which does not indicate a payment. Teacher review counts only verified applicants with no review date. Expiring means within the next seven days. Registrations count existing non-admin accounts by creation month, excluding deleted accounts. Attendance and individual teacher summaries use the returned private lesson records only. Feedback shows the average with the number of ratings in parentheses. Weekly group attendance is not inferred.

The ledger begins with the first successful Studio confirmation. Confirm only after independently verifying the UPI transaction. Enter the same bank reference for any retry. The server normalizes case and whitespace and stores a digest, never the original reference. Duplicates in this ledger roll back the access change. Confirmations outside Studio, including older clients, are not captured. Check older records separately. Gross monthly figures use the verification date in India and do not reconcile bank settlements, refunds or chargebacks. Renewals count confirmations made while the prior term was active. Deleting a user clears their ledger identifier and preserves amounts.

The release does not send automatic messages. Notices are published on explicit confirmation. Weekly reminders open individual WhatsApp drafts after rechecking eligibility. No service key, CV, contact list or production export is needed for testing.

## Separate weekly batches

For the weekday release, apply `supabase/weekday-batches.sql` after the ten-subject migration and publish the new pages and Admin Studio together. Review any existing off-timetable bookings and shared rooms before changing the schedule. No existing booking changes on installation.

In Calendar, open Weekly classes. Choose a grade and a date in the desired week. Choose one of the 20 slots and choose an eligible teacher. Supply a private Google Meet URL for that grade and subject. Review the grade, subject and date before confirming. Repeat for each session. Bookings do not recur automatically. The same room can be used again for the same grade and subject on either day and in later weeks. Keep private lesson rooms separate.

| Day | 5–6 PM IST | 6–7 PM IST | 7–8 PM IST | 8–9 PM IST |
| --- | --- | --- | --- | --- |
| Monday | Mathematics | Biology | English | History |
| Tuesday | Physics | Geography | Bengali | Computer |
| Wednesday | Chemistry | Mathematics | Hindi | English |
| Thursday | Biology | Physics | History | Bengali |
| Friday | Geography | Chemistry | Computer | Hindi |

Plan for seven simultaneous rooms and seven instructors per slot. A complete week across Classes 6–12 has 140 bookings. Review consent and membership eligibility before sending any invitation. WhatsApp opt-in remains required for invitations.

## Phase 3.1 · Teacher and batch planner

For a separately authorized release, verify a recoverable database backup, apply supabase/phase31-batches.sql once after weekday-batches.sql and publish the matching shell immediately. Refresh existing Admin Studio tabs. Older clients cannot use the retired teacherless booking endpoint. The migration preserves existing bookings. Check any unassigned bookings in Batches. Never apply the disposable test fixture to production.

1. Open Batches (More on mobile). Choose a date in the week you want. The planner shows all 140 slots before creating any bookings. Staffing counts published assignments, including substitutes. The completion count measures delivered classes separately.
2. Choose a class or leave all selected. Suggest teachers considers future vacancies in the selected grades, skips cancelled dates, and checks reviewed subjects, grades, membership duration and private sessions. List subjects separately with commas in teacher applications. Free-form descriptions may need review. No matching teacher means the slot stays vacant.
3. Supply a separate Google Meet room for each grade and subject. Suggestions may reuse the previous booking’s room for that combination. Verify every room and teacher. Drafts stay in memory until you leave or reload. Review covers all grades, even hidden rows. Publishing saves ready entries together. Use Calendar to manage cancellations and invitations separately.
4. Choose Manage teacher for a published session. Select a substitute for one date or choose the original teacher to restore them. Only the effective teacher gets teacher access. Changing a booking cannot retract an already shared URL. Rotate the room by cancelling and rebooking if required.
5. Mark the effective teacher present or absent after the start. Mark a delivered class completed after the end. Completed counts as attended. Check Teacher attendance for the selected week. Private lesson attendance remains separate.

## Admin-managed free enrolment

Open People → Free enrolment. Choose Add student or Add teacher. Enter a name or nickname, select the class or classes and choose the weekly subjects. Only a verified membership administrator can view or change this roster. Use initials to distinguish people with the same name and enrolment. The short identifier helps match each person in the planner.

- Students appear in the current managed student list for their grade and subjects in Batches. This list reflects current enrolment, including when browsing older weeks. It does not record student attendance.
- Teachers appear as Managed in the weekly planner, including the substitute selection. They can teach the grades and subjects you selected. Review their qualifications yourself before assigning them. Attendance and overlapping weekly class checks apply.
- Edit details or archive inactive entries. Reassign any current or upcoming classes before archiving a teacher or removing assigned subjects. Switch to Archived to restore a record. Records remain active until archived.
- These entries have no Auth identity, dashboard, paid membership, payment receipt or automatic invitation. Regular registration, payment, private lessons and membership reporting remain separate. A later independent sign-up does not link the two records. Archive the managed entry if moving to a registered account.

For a separately approved release, apply supabase/managed-enrolment.sql once after phase31-batches.sql, then publish the matching public shell. The disposable database fixture reruns the original booking tests and checks managed enrolment without touching real accounts. Never run test fixtures on production.

## Phase 3.2 · Admission controls

Release order matters. Run the disposable membership fixture, install supabase/admissions.sql after managed-enrolment.sql, apply supabase/batch-limit.sql, and publish the matching website. Refresh existing tabs. For sites already on Phase 3.2 apply only the batch-limit migration. Batches without settings default to Open when ready with a maximum of 30 students. Existing pauses, waiting lists and smaller limits remain in effect. Existing access, teacher subscriptions and free enrolment remain available. Previously shared payment details cannot be recalled.

1. In Admissions, choose a grade and a subject. Choose All 10 subjects to replace the settings for the whole grade. Set a student limit of 1–30 excluding the host. There is no separate admission approval. Keep verifying payments as usual. Confirm the host can run one-hour group meetings for that group size. The app checks the saved room URL and teacher eligibility, not the host's external subscription.
2. Paused means unavailable. Waiting list only shows Starting soon. Open when ready also requires study materials, two published 60-minute sessions on different days in the next seven days, each with an eligible assigned teacher and a Meet link, and capacity. Missing study materials close checkout. A missing booking shows Starting soon. Full includes managed students and unexpired reservations. One unavailable subject closes the bundle. Continue scheduling weekly throughout the membership term.
3. A signed-in, verified student can join or leave the waiting list or request the next batch when full. The administrator can review requests oldest first and close them manually. This does not send a message, allocate a seat or take payment.
4. Reserving opens UPI for 15 minutes and replaces the student's previous hold. A bundle holds one seat per subject. A renewal reuses the student's seat. A hold is not a payment. Check the UPI reference promptly. Approval checks current availability again, including after a hold expires. If a transfer has arrived for a closed batch, reconcile it privately and arrange a replacement or refund before proceeding. Never ask for a second transfer.
5. The limit also applies to managed enrolments and restorations, even when public sales are paused. At capacity the next student can request the next batch. A vacancy reopens a ready batch automatically, without assigning the seat to anyone. Lowering limits does not remove existing students. Review any over-capacity batches before reopening. Pausing new sales does not cancel bookings.

## Twice-weekly timetable

Apply supabase/twice-weekly.sql after batch-limit.sql and publish the matching site. The migration stops if there are active or upcoming weekly sessions. Refresh open tabs. Each grade and subject still has one shared roster of up to 30 students. Each student receives two 60-minute classes on different weekdays. Staff the current and following week to maintain the rolling seven-day window. Publish, cancel, assign cover and record attendance separately by start time. Prices, payment verification and private lessons remain unchanged.

## Separate weekly classes by school board

Apply `supabase/boards.sql` after `twice-weekly.sql` on an empty weekly roster. The migration aborts if existing batches or enrolments would need manual classification. Refresh all open tabs after the website is published.

Choose West Bengal, CBSE or ICSE / ISC in Admissions and the batch planner. Each board has 70 class and subject combinations with 30 seats each and 140 one-hour slots per week. Confirm both upcoming sessions for each subject before taking payment. Assign teachers whose reviewed boards match, or select the boards taught when adding a managed teacher. Use a separate Meet room for each board, class and subject. A teacher can cover several boards at different times. Simultaneous slots require separate teachers.

Match the board in the payment note (WB, CBSE or ICSE-ISC) with the paid board and verify the transaction. A student's study profile cannot change their paid batch. Managed students have one board and no personal login. Learning materials and individual lessons remain separate from weekly batch scheduling.

## NEET and JEE

Apply `supabase/entrance.sql` after boards.sql, then academic-operations.sql and shared-exams.sql. The last migration stops if any old exam records require reconciliation. In Batches choose NEET or JEE, then filter Class 11 or Class 12. All boards share each of these four batches. Each batch has 15 weekly slots. Assign available teachers qualified for the class and subject regardless of their school board. Keep each room private to its exam, class and subject. Book Physics at 5 PM, Chemistry at 6 PM and Biology (NEET) or Mathematics (JEE) at 7 PM Monday through Friday, IST. Check both weeks when the next seven days span a weekend.

The ₹1,499 fee covers one month of one exam batch, independent of school plans. Students can request one exam batch at a time because the schedules overlap. Only offer payment when all 15 upcoming classes have eligible teachers and valid rooms. Each cohort allows 30 students including managed students and unexpired reservations. From Members, match the student's exam and class to the payment note and verify the actual UPI transaction before confirming. An expired hold requires a fresh capacity and schedule check, performed automatically on confirmation. A cancelled or under-staffed week pauses new confirmations. Use the exam-specific revoke action to end exam access. This does not refund payments.

Free exam enrolment remains available under Managed. Select the exam for a student, then the class. The three subjects are fixed. A managed record has no personal dashboard.

## Phase 3.3 academic operations

Open Calendar for teacher availability and the student register. A teacher can block their own free hours in Account. An administrator can also manage hours for teachers without accounts. Choose the week and select an hour to block or reopen it. Times follow IST. Reassign a booking first if the teacher cannot attend.

In Batches, check Weekly batch readiness by board or exam and class. A ready row has a teacher and a valid room for each session. Review Admissions separately for materials, seat limits and reservations. Use Find substitute when another eligible teacher is available. Review and save drafts to publish cover. Check for timetable conflicts before accepting payment. Existing school and exam commitments, pending reservations and private lessons can block an overlapping choice.

Opening Meet from a student account records the first check-in from ten minutes before the scheduled start until the end. It does not verify attendance or duration. The assigned teacher (including an active substitute) or an administrator confirms each student as present, absent or excused. Mark absences after the lesson ends. Choose the IST date and refresh the register before correcting a record. Staff can correct the last 90 days. Managed students have no login and require staff marking.

In Account, students can review the last 30 days of attendance. Class alerts cover the next 24 hours, recent cancellations, absences and upcoming expiry within seven days. Receipts show the last 50 verified payments for that account. Alerts refresh while the page is visible. No external reminders are sent.

Install supabase/academic-operations.sql once after entrance.sql, before publishing the matching frontend. Only run academic-operations-test.sql in the disposable database fixture.
