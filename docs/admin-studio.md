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

In Calendar, open Weekly classes. Choose a grade and a date in the desired week. Choose one of the 10 slots and supply a private Google Meet URL for that grade and subject. Review the grade, subject and date before confirming. Repeat for each session. Bookings do not recur automatically. The same room can be used again for the same grade and subject in another week. Keep private lesson rooms separate.

| Day | 5–7 PM IST | 7–9 PM IST |
| --- | --- | --- |
| Monday | Mathematics | English |
| Tuesday | Physics | Bengali |
| Wednesday | Chemistry | Hindi |
| Thursday | Biology | History |
| Friday | Geography | Computer |

Plan for seven simultaneous rooms and seven instructors per slot. A complete week across Classes 6–12 has 70 bookings. The administrator arranges staffing separately. Review consent and membership eligibility before sending any invitation. Teacher opt-in remains unchanged.
