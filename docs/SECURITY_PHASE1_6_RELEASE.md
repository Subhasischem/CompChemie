# Phase 1.6 — consolidated security release candidate

This branch combines open drafts #46–50 against main at ab8926953f05d15450b970d60752dd8c1abe9b9b. No production action is authorized. Keep the five separate drafts unmerged; prefer this consolidated candidate after staging review, not five sequential merges.

## Integrated behavior
- The actual Edge entrypoint wraps the Phase 1.4 bounded HTTP handler with Phase 1.5 minimized telemetry. The handler verifies Auth with the public project key, checks cc_workspace_role (admin, teacher or reviewed_student), validates the configured global ceiling, then uses the elevated client only for cc_ai_reserve_request. Revision-only students retain collaboration, but cannot use legacy workspace or AI. Membership cannot be established just by email verification.
- Both quota decisions are atomic in the database; unexpected values and missing configuration fail closed. The old service-only quota RPC remains for the reservation function and legacy deployment compatibility; keep the old endpoint paused and verify it has stopped serving before enabling billing. The newer endpoint never calls that RPC directly. The monitoring SQL uses the per-account meter maintained by the global reservation, so authorized review counts remain consistent.
- Classroom owner/member checks use current membership; teacher access still requires explicit classroom roster authorization. Existing profile/backup self-service remains unchanged. Audit triggers record committed entitlement and admin changes only. No data is removed by access revocation.
- Existing browser gates and storage RLS remain separate security boundaries. Updated browser fixtures return the correct workspace role; their mocked success is not proof of live authorization. The service worker cache version from #47 is preserved.

## Staging migration order
Review current deployed schema and backups first; do not re-run all historical migrations on an existing database. In a fresh disposable fixture the baseline is loaded in dependency order: traffic analytics, secure-access, private-content, paid-access, class-access, study units/offers, weekly classes, annual membership, teacher membership/application/portals, phase12, phase14, phase16/16_2/16_3/16_5/16_6 and phase17_1. Verify each prerequisite on staging. Then apply:
1. ai-global-quota.sql (after phase14)
2. workspace-role.sql (after paid/class/study/teacher/portal prerequisites)
3. classroom-privacy-phase1.3.sql (after phase17_1 and teacher membership)
4. security-monitoring-phase1.5.sql (after memberships, quota infrastructure)

No real data in fixtures. Existing component-specific tests remain; integrated CI executes original quota and role SQL tests in a separate synthetic DB and checks cross-module role, classroom, audit and global quota interactions. API/privacy/role/quota/telemetry unit tests run on the same integrated handler. Existing browser, database and quality suites remain required.

## Release gate (owner approval required)
- [ ] Verify backups and staging restores; compare production schema/grants with read-only inspection. Review legacy classroom teachers without active teacher entitlement; reconcile manually without deleting records.
- [ ] Require green security monitoring, quality, sharing database and browser QA on the exact candidate SHA. Confirm required status checks separately; no branch protection changed.
- [ ] Test real Deno/Supabase SDK/gateway, browser role transitions and stored data access with synthetic accounts, including simultaneous last-slot quota reservations, expiry/revocation, reinstatement and actual images. No live provider credits needed for mocked tests; use tightly bounded test provider credentials only if approved.
- [ ] Verify storage bucket visibility, RLS, API credentials, Auth abuse limits, CAPTCHA and redirects; review dashboard settings and logs. Confirm no old unbounded endpoint remains active.
- [ ] Decide capacity, retention and authorized audit reviewer. Schedule trusted 30-day cleanup only after approval; no schedule or automatic alerts included. Review thresholds and provider budget. Confirm platform logs do not leak data.
- [ ] Stage complete Edge Function directory, updated browser shell and SQL dependency order. Test cached/old client behavior and ensure fail-closed if missing RPC; do not weaken authorization to accommodate older assets.
- [ ] Obtain owner approval before any production migration, main merge or release dispatch; keep existing manual release safeguards.

## Rollback
First pause AI by setting the global ceiling to zero (or disable endpoint through the owner-controlled dashboard); verify no provider calls. Never return to the original unbounded AI endpoint while billing is enabled. Restore a known secure compatible shell and backend together only after staging verification, preserving classroom and audit data. If a new migration must be reverted, review grants and dependency order; restore prior definitions/policies only with explicit acknowledgement of security consequences. Preserve audit evidence and backups privately; do not delete student data or roll back permission checks blindly. Verify synthetic deny/allow cases after recovery.

Earlier independent phase documents retain historical context; this document and the integrated AI setup supersede their conflict-resolution and rollout instructions. Staging and production verification remain pending even if all CI passes.
