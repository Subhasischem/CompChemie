# Phase 1.9 — consolidated security release review

## Scope and review decision

Final draft against main (baseline ab8926953f05d15450b970d60752dd8c1abe9b9b).
The existing stacked chain is #51 -> #52 -> #53 at
db27286924fbb478595c9d22fff89de9fd7f6f94; it was six commits ahead and
zero behind main at review. Start from that exact tip rather than merging
each draft separately. Earlier drafts remain intact. No production changes,
release dispatch, branch protection changes, alert routing, or secret access
are authorized.

**HOLD production release until hosted staging and owner approval.**

### Verified source findings and proposed fixes
- Reviewed all 48 changed files in the stacked candidate and 172 selected
  source/config/test files, including the dependency declarations. A subsequent
  pattern review covered all 332 accessible non-PNG tracked files; no known
  credential format was detected in that text review. This is not
  assurance about all history, logs, artifacts, or hosted secret storage.
- Playwright 1.51.1 was used by browser QA and the manual production acceptance
  workflow. GitHub advisory CVE-2025-59288 / GHSA-7mvr-c777-76hp affects versions
  before 1.55.1; the vulnerable installer paths do not establish a compromise
  of this repository. Upgrade both to 1.66.1, released 2026-12-18.
  The normal browser QA resolves an isolated dependency lock, audits the
  resolved dependency set at high severity, installs that same lock without
  lifecycle scripts, and uses the installed Playwright binary.
  The manually gated production acceptance workflow is NOT dispatched.
- Runtime browser/CDN and Edge Supabase SDK references used floating 2.x
  versions. Pin both to official scoped SDK 2.121.0 (2026-12-21); update the
  test mocks and invalidate the shell cache (1.7.17). This avoids unreviewed
  direct-version drift. CDN SRI, Deno transitive lock and actual SDK/Edge
  runtime compatibility still require separate verification. Browser mocks
  cannot prove the hosted SDK works.
- Add a CI-only tracked-checkout credential-pattern scan that reports only
  category and path. It deliberately distinguishes public anon JWTs from
  potentially sensitive JWTs, and checks common provider/token/private key
  formats. It is not a full secret scanner and does not check history,
  untracked files, release artifacts or hosted settings. Do not paste
  suspected secrets in issues; investigate privately and rotate if confirmed.
- Existing Android direct dependency declarations: Android Gradle plugin
  8.7.3, androidx.browser 1.8.0, JUnit 4.13.2; browser QA pngjs 7.0.0 and
  jsqr 1.4.0; CI Node 22, PostgreSQL 15, Gradle 8.9 and Java 17.
  No complete Android/Deno SBOM or transitive advisory scan was performed.
  Actions version tags and container tags remain mutable; use verified
  immutable references and a reviewed dependency lock in a follow-up.
  The npm audit is a point-in-time registry result, not a proof of zero risk.

References:
- https://github.com/advisories/GHSA-7mvr-c777-76hp
- https://github.com/microsoft/playwright/releases/tag/v1.66.1
- https://github.com/supabase/supabase-js/releases/tag/v2.121.0

## Release sequence and migration compatibility

The security migrations have been exercised together on PostgreSQL 15 using
the actual SQL with stub Auth and Storage schemas, and the logical recovery
rehearsal restored data and security grants. This is not a migration against
the hosted project's current schema. The baseline fixture is **not** a
production migration script. Inventory the deployed schemas, extensions,
policies, function signatures, grants and data dependencies in isolated
staging first. Do not replay historical migrations on an existing database.

Subject to that inventory, apply the four additive phase SQL files in
the documented dependency order: ai-global-quota.sql, workspace-role.sql,
classroom-privacy-phase1.3.sql, security-monitoring-phase1.5.sql. Review
existing constraints, lock duration, expected RPC grants and role access,
and verify that no unauthorized accounts can read protected resources.
Use the complete revised chemistry-ai function directory and matching web
shell only after backend prerequisites are confirmed. Keep AI paused until
all real runtime checks pass, including old client/cache compatibility.
Do not restore an unbounded legacy AI endpoint or blindly restore older
authorization policies. See Phase 1.6, 1.7 and 1.8 documents for details.

## Evidence-based readiness rubric (not a security certification)

Award points only after the corresponding evidence is verified on the exact
final candidate. The first five rows are repository/CI gates; remaining
rows require separate owner-approved infrastructure access.

| Gate | Points | Required evidence |
| --- | ---: | --- |
| Security controls and code regression | 20 | CI unit/browser boundary suites pass |
| Migration and database privacy | 15 | Integrated migrations and database tests pass |
| Concurrency and logical recovery | 10 | Actual PostgreSQL races and restore pass |
| Dependency hygiene and checkout scan | 10 | Browser dependencies audited, pins and scan regression pass |
| Release guard and draft isolation | 5 | Read-only gates pass, main unchanged |
| Hosted Auth/Edge/Storage and actual role transitions | 20 | Synthetic hosted staging evidence |
| Hosted backup/restore and operational controls | 10 | Object bytes, backup, emergency pause, alerts and reconciliation |
| Owner approval and deployment readiness | 10 | Required checks, full dependency review, agreed recovery/rollback and explicit authorization |

A green repository suite can earn at most 60/100; hosted checks and approval
remain mandatory regardless of numeric score. Record the final SHA and
workflow links in the PR; never infer a production pass from a mock.

## Blocking checklist
- [ ] Isolated hosted staging schema parity and migration compatibility.
- [ ] Actual Auth / Deno SDK / Edge gateway including positive provider path.
- [ ] Private object download and real file backup/restore, browser cached/old client and Android transition.
- [ ] Reconcile membership and quota deltas after recovery; measure hosted RPO/RTO.
- [ ] Confirm alert delivery and emergency pause on the hosted candidate.
- [ ] Full dependency/secret-history review and authorized owner approval of exact SHA.
- [ ] Separately approve the rollout. Do not merge or dispatch production from this draft.

This final draft supersedes the prior stacked drafts for review purposes only.
Keep all earlier drafts unmerged; do not merge them sequentially.
