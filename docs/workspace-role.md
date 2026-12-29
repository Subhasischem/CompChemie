# Phase 1.2 — workspace access roles
The current membership landing page only exposes the legacy workspace for paid teachers, administrators and classes whose complete legacy inventory has been reviewed. The previous direct URL gate and AI endpoint accepted any active membership. This change aligns them with a single read-only database decision, without changing membership prices, expiry, approval or paid class assignment.

| Role returned by cc_workspace_role() | Legacy workspace and AI | Active-member collaboration pages |
| --- | --- | --- |
| admin | allowed | allowed |
| teacher | allowed | allowed |
| reviewed_student | allowed for their reviewed class | allowed |
| revision_student | denied | allowed |
| denied | denied | denied |

Existing class-specific storage RLS continues to enforce which files may be downloaded. Notes, Booster, registration, payment, private lessons and renewal routes are unchanged. Member-wide classroom and worksheet sharing pages intentionally retain existing access, but their independent backend owner/invitation checks still apply. Browser routing is not a security boundary: the Edge Function now checks the same role before AI quota or provider access. This does not audit or change all classroom/shared worksheet RPCs; their independent membership and object-level authorization remain a follow-up.

## Safe rollout
1. Apply workspace-role.sql AFTER class-access, study-offers and teacher-membership and the current portal/application migrations, in an isolated Supabase staging project. Run workspace-role-test.sql on a staging database with an empty private bucket/review catalogue; it inserts synthetic metadata, rolls back, and must never run in production.
2. Run `node --test tests/workspace-role.cjs` on Node 22.15+ or 24. Run the updated browser QA against a localhost staging shell. The mocks do not prove deployed SQL authorization.
3. With staging accounts verify direct URLs, class inventory review changes, sign out/account switch, expiry/revocation, offline/resume, teacher and administrator membership, shared worksheet and classroom routes, and AI denied/allowed cases. Use no real student data or live AI credits. Test private storage cross-class denial separately.
4. Deploy the SQL read-only RPC **before** deploying the updated Edge Function and web shell (old deployments do not call the RPC). Deploy only after passing staging and owner approval. The gate and AI fail closed on missing RPC, including deployment order mistakes. No database data change or new service secrets. Cache version updated; old distributed software is not recalled by this change.
5. PR #46 (the shared AI request ceiling) remains independently drafted. When combining both branches, retain both changes to the Edge Function and adapt its quota test membership mock to return a valid workspace role for cc_workspace_role; rerun both suites before deployment. Neither PR is a deployment authorization.
