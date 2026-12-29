# Phase 2.5 — Classroom Studio audit and release notes

## Verified source findings (main, ab892695)
- Existing teacher approval, invitation RPCs, verified member/owner policies, timed tests, grade drafts and PDF reports were inspected in classroom scripts and Phase 16–17.1 SQL. They are not proof of live database configuration.
- Written assignments had deadlines but no scheduled release. The notification feed bypasses RLS as a security-definer function, so release must also be enforced there.
- No daily attendance records were present in Classroom Studio's inspected schema. Membership/submissions are not attendance.
- Existing analytics counted all assignments in the denominator; adding scheduled assignments requires excluding unreleased work.
- Account epoch previously checked only at render completion; a busy request could suppress a new-account refresh, and queued exam saves could continue after closing the overlay.
- Grading RPC already validates marks, owner and publication; grade edits now also validate at the UI and offer actionable feedback prompts.

## Implementation and privacy
- Teacher dashboard and assignment status filter; scheduled written assignment release is optional and backward-compatible for existing rows. Date/time fields use device local time and convert to UTC. Attendance dates use IST.
- Attendance is explicit teacher-recorded present/absent/excused or not recorded; no automated tracking or personal data added. Table has RLS, no direct writes, owner-only checked RPC, and membership FK. Student sees only their own entry. Leaving/removal cascades attendance like existing submissions. No attendance export.
- Scheduled instructions and titles are withheld by RLS and notification feed; the release timestamp does not alter existing exam timing. Released work only in report/analytics denominators. Student defense-in-depth filters out unexpected peer submissions and unpublished results.
- Auth-scoped query guards reject stale responses and stop deferred requests; already transmitted requests cannot be recalled. Database authorization is the authoritative security boundary.
- No existing grades, invitations, or attendance are accessed from production. No background job or external tracking.

## Release
Apply `supabase/classroom-phase2.5.sql` only after reviewed Phase 16–17.1 and reconciliation with pending security PR #54 in an isolated staging database. Do not re-run an older notification migration after this one. Run tests and inspect mobile screen captures. No environment migration, production deployment, or merge is part of this draft. Teacher display names, attendance date-range export, automatic timetable/recurring classes, bulk grading, and notification push remain follow-ups. Database tests verify disposable PostgreSQL, not real production deployment. 
