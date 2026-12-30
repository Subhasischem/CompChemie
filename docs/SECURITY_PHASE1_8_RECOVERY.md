# Phase 1.8 — recovery and release readiness

Stacked on Phase 1.7 (draft PR #52). No deployment, release dispatch,
production database access, secret change or main merge is authorized.

## Automated logical backup rehearsal

Security monitoring QA creates two **new disposable PostgreSQL 15 databases**
on the existing CI service, applies the real integrated migration fixture
(with its synthetic Auth/Storage stubs), generates a logical custom-format
backup with the matching PostgreSQL 15 container client, computes its SHA-256
checksum, and restores it transactionally to
a separate database. It preserves owners and grants (the source and target
share the same test cluster roles). No archive is uploaded or retained.
The checks cover synthetic users, classroom and roster rows, storage metadata,
quota counters, function grants, RLS, workspace roles, revoked-member denial,
audit history and identity sequence/trigger behavior after recovery.

The source also receives a simulated membership revocation after backup.
The destination must retain the earlier state, and the original database
must remain unchanged by the restore. This intentionally demonstrates why
post-backup revocations and other entitlement changes must be reconciled
before reopening a restored environment. The recorded elapsed time is for
a tiny CI dataset only; it is not a hosted RTO measurement or guarantee.
The checksum verifies transfer integrity, not authenticity or encryption.

Neither managed Supabase backups, PITR, cluster roles on a different host,
Auth sessions, physical storage objects, provider secrets, nor hosted
staging restore have been verified by this test.

## Emergency AI isolation (candidate code only)

- The new server-only flag CC_AI_EMERGENCY_STOP is unset by default for
  compatibility. Exact '0' permits the normal role/quota checks; '1' or any
  other present value pauses requests with HTTP 503 and no-store. The check
  occurs before Auth/backend work and again before reservation and provider
  invocation. An already-reserved request is not refunded if paused.
- Once an approved deployment of the new handler is verified, an authorized
  operator can set the flag to '1' in the separate project's Edge Function
  secret settings. Retain the existing CC_AI_GLOBAL_DAILY_LIMIT=0
  fallback for the prior candidate. Never add either to browser code.
- A secret/configuration change is not proof that old workers have refreshed
  or that already-dispatched provider requests have stopped. Verify every
  served version, check aggregate quota/provider usage, disable the endpoint
  or revoke the dedicated provider key when necessary. Do not re-enable an
  unbounded legacy function. Confirm web and Android behavior.
- Resume only after incident owner approval, current entitlement reconciliation,
  successful staging smoke and approved capacity; set the flag to '0' or
  remove it, and verify the fail-closed quota path. No automatic resume.

## Backup ownership and release evidence (owner must approve)
Proposed initial targets for planning only: database RPO 24 hours, service
RTO 4 hours. These are **unmeasured**; revise according to actual plan,
data volume, recovery rehearsals and student-facing requirements.

| Coverage | Evidence required before release |
| --- | --- |
| Database | Current backup timestamp, retention/plan and successful isolated hosted restore with exact candidate SHA |
| Auth | Account/identity recovery, current-session invalidation behavior, MFA and redirects, custom role credentials |
| Object storage | Independent private-object backup, inventory/checksums, restoration of actual bytes, policies and signed URL behavior |
| Application | Tagged known-good secure web/Android build and complete Edge function bundle; cache/version compatibility |
| Configuration | Private encrypted inventory of settings and secret ownership; validate references without exporting values |
| Audit | Protected audit evidence and retention; reconcile grants, revocations and provider meters after snapshot |
| Alerting | Named primary/backup operator, private channel, synthetic notification delivery and acknowledgement test |
| Release | Approved SHA, green CI, hosted staging gateway/restore evidence, rollback owner and separate explicit authorization |

Supabase's database backup does not restore deleted Storage API objects;
object bytes need independent protection:
https://supabase.com/docs/guides/platform/backups
Dashboard edits do not supply source-control rollback for Edge Functions:
https://supabase.com/docs/guides/functions/quickstart-dashboard
Use the versioned source and owner-approved platform procedure. Verify
the available plan and restore mechanism before promising retention or PITR.
Never put production backups, student data, JWTs, raw logs, CVs or keys
in GitHub, CI artifacts, public storage, or chat. Store them in owner-approved
encrypted private storage with restricted access and a retention policy.

## Incident runbook

1. Assign incident owner and record UTC time, affected service and scope.
   Treat suspicious activity as a signal, not proof of compromise.
2. Contain: pause AI if relevant, restrict affected sessions or credentials,
   preserve secure access controls. Do not delete evidence or student records.
3. Keep private minimal evidence (request counts, event codes, commit IDs,
   configuration change times and provider usage); no raw learner prompts.
   Rotate exposed server-side keys through authorized platform controls;
   verify old credentials no longer work and avoid leaking replacements.
4. Restore only into a separate approved staging project first. Compare
   database version, extensions, grants, RLS, functions, identities, object
   inventory, and actual file access. Run Phase 1.7 smoke, including revocation.
5. Reconcile changes since the snapshot, especially revoked/expired
   memberships, account deletions and bans, payment approvals, classroom
   assignments, audit events and AI spend. Do not reset a daily budget
   by restoring stale quota counters. Keep service paused until reconciled.
6. Escalate suspected student-data exposure privately to the accountable owner
   for applicable privacy/notification obligations. Confirm corrective steps
   and review the incident before restoring service. No alert delivery or
   incident notification is enabled by this PR.

## Release gate (all required)
- [ ] Four CI workflows green on the exact proposed release SHA.
- [ ] Real local Supabase CLI and hosted staging smoke, real storage downloads,
  actual Auth/Edge runtime and positive provider path verified.
- [ ] Hosted database/object restore rehearsed and actual RPO/RTO recorded.
- [ ] Snapshot delta, quotas, expired/revoked grants and identities reconciled.
- [ ] Emergency pause and recovery tested on the actual hosted candidate,
  alert delivery and acknowledgement tested with synthetic events.
- [ ] Secure old-client compatibility, dashboard settings, secret ownership
  and required GitHub checks reviewed. No branch protection modified here.
- [ ] Owner authorizes the exact SHA and rollout/rollback sequence separately.

Do not merge this stacked draft as a shortcut around the earlier integration
release gate. The production rollout remains unapproved.
