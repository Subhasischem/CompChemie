# Phase 1.3 — student data privacy and classroom authorization

## Verified in the repository (not a production penetration test)

- Phase 17.1's `cc_verified_account` checks email confirmation and bans, but not paid membership. The existing ownership/enrolment helpers and direct self-row RLS branches can therefore allow a verified expired, revoked, pending or unassigned account to use classroom records or RPCs independently of the web gate.
- Classroom creation and ownership use the separately provisioned `cc_teachers` roster. A stale roster entry can outlive a teacher's paid-track authorization.
- Existing isolation mechanisms are retained: private invitation column grants; student-only submission and published-grade rows; owner-only grading; no direct access to exam question/answer keys, attempts, announcements or read receipts; verified self-only profiles and learning backups. Exam operations already use the membership helper; they inherit the new check.
- Private teaching schedules, teacher CVs and class history have separate RPC checks and prior synthetic tests; this change does not rewrite them. Source review is not evidence of the deployed database schema or absence of other defects.

## Proposed change

Apply `classroom-privacy-phase1.3.sql` **after** Phase 17.1, the paid membership/teacher migrations and classroom migrations. It is transactional and repeatable. It replaces permission helpers, intersects six classroom tables with restrictive current-membership RLS, updates owner/create policies and hardens invitation and notification writes. No data migration, deletion, service key, client deployment, or production action is included.

A classroom participant needs verified, unbanned, active assigned membership or administrator status. To create/manage a classroom, the caller also needs an explicit `cc_teachers` row and active teacher track (or administrator status); the caller must own the requested classroom. An administrator without this explicit grant is not automatically a classroom owner. An active invited participant can still join; teacher ownership does not imply access to unrelated classrooms.

This intentionally changes eligibility for legacy roster-only teachers. Before release, reconcile approved teachers who lack a current teacher membership; do not remove their records or auto-grant membership. Keep personal profile and backup self-service available to verified accounts even when their classroom access expires. The existing leave/remove-enrolment deletion semantics remain unchanged and should be reviewed separately for retention and safeguarding requirements.

## Regression and release gate

The existing disposable PostgreSQL CI job loads the actual membership and classroom SQL migrations, applies this migration twice, then runs `tests/classroom-privacy-db-fixture.sql` using synthetic JWT identities and authenticated/anonymous database roles. It checks positive and negative access, grade publication, exam answer-key exclusion and attempts, invite privacy, teacher downgrade, membership states, and retained records after revocation/reinstatement.

CI invocation after the existing membership database fixture (never run the fixture on production):
`psql -h localhost -U postgres -d membership_qa -v ON_ERROR_STOP=1 -f tests/classroom-privacy-db-fixture.sql`

Before release: require CI success, compare staging schema and grant inventory, run isolated staging accounts with the actual Supabase Auth/RLS and REST interfaces, verify enrollment/teacher provisioning and expiry transitions, and review retention policies, shared-device behavior and private lesson/CV operations separately. Do not use real student records in tests. Stop on unexpected denial, leakage or lost data. For rollback, restore the prior Phase 17.1 helper/RPC definitions and original classroom policies and drop only the newly named restrictive policies/helpers after reviewing the security consequences; do not delete records.
