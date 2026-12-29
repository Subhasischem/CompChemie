# Phase 1.7 — disposable staging rehearsal
Stacked on the integrated security candidate, PR #51. This PR does not deploy,
change application code, access a hosted project, add a production secret,
or authorize a release. **Hosted staging and production are not validated.**

## Automatic QA
Security monitoring QA loads the actual migrations into a separate PostgreSQL
15 service database with stub Auth and Storage schemas and no real data.
Independent psql sessions race the global ceiling, per-account ceiling and
global ceiling again; exactly one of twelve concurrent requests must succeed
at each last slot, and the global/per-account meters must remain consistent.
The runner is CI-only, connects to an explicit loopback database and checks
its synthetic fixture marker and empty data. Node tests exercise the local
smoke client against mocked responses; these are not real Auth/Edge results.

## Actual local Supabase gateway rehearsal (manual, not run by CI)
Requires Docker, a supported Supabase CLI, psql and Node 22+. Use a new local
CLI project with default API port 54321 and database port 54322 (no remote
tunnel, no linked project, no production environment variables or credentials).
Use a temporary directory outside this repository. Do not point these SQL
scripts at an existing project or reuse a local database with real data.

1. In the temporary directory, run the CLI's init and start commands
   (supabase init; supabase start). Use a unique project ID.
   Confirm supabase status shows only local endpoints. Never use supabase link,
   db push, functions deploy, or remote secrets commands for this rehearsal.
2. From this repository, run the bootstrap against the new local database:
   
       psql -X -h 127.0.0.1 -p 54322 -U postgres -d postgres -f tests/staging-local-bootstrap.sql

   Use only the temporary local DB password when prompted. The bootstrap
   applies the integrated migration order and uses a minimal booster-table stub
   (the historical full booster schema is not supplied by this fixture).
3. In the local Studio Auth UI create exactly six confirmed password users,
   all with the same temporary synthetic password, no real personal data,
   no registration metadata: cc-phase17-teacher@example.invalid,
   cc-phase17-member@example.invalid, cc-phase17-outsider@example.invalid,
   cc-phase17-revision@example.invalid, cc-phase17-denied@example.invalid,
   cc-phase17-admin@example.invalid. The teacher is assigned a synthetic
   application and CV by the seed. Use no real contact details.
4. In local Studio Storage, use cc-protected-content (private) and upload
   exactly two tiny dummy HTML files, worksheet-engine.html and
   classes/10/worksheet-engine.html. Do not upload private learning assets.
   Then execute:

       psql -X -h 127.0.0.1 -p 54322 -U postgres -d postgres -f tests/staging-local-seed.sql

   Seed refuses a nonempty/non-synthetic project or unexpected inventory.
5. Copy the candidate's entire supabase/functions/chemistry-ai directory into
   the temporary CLI project's supabase/functions directory. In the temporary
   directory create an untracked local env file containing only:
   
       OPENAI_API_KEY=invalid-synthetic-test-key
       CC_AI_GLOBAL_DAILY_LIMIT=0

   Serve the function locally via supabase functions serve chemistry-ai
   --env-file /absolute/path/to/temporary-env-file. Do not disable JWT
   verification. Do not use a valid provider credential. Check local CLI
   configuration to ensure no inherited provider credentials. The zero limit
   is intentional: the exact existing handler must return the disabled
   capacity error, never reserve quota or request a paid answer.
6. From this repository, using only the local public anon key from the CLI
   and the synthetic password, set CC_STAGING_ANON_KEY and
   CC_STAGING_PASSWORD in your local shell (do not commit or paste them into
   GitHub). Run:

       CC_STAGING_URL=http://127.0.0.1:54321 \
       CC_STAGING_ACK=synthetic-local-ai-disabled \
       node tests/staging-local-smoke.mjs

   The smoke client refuses all other URLs, rejects redirects, and never needs
   a service-role key. It signs in via real Auth, checks six role decisions,
   RLS classroom visibility, sensitive RPC denial, administrator review,
   CORS, AI denial/capacity and synthetic member revocation on an existing JWT
   with matching audit evidence. It intentionally revokes the fixture member;
   build a fresh project for subsequent runs. Expected: 14 PASS messages.
   Actual local gateway execution remains outstanding until a real stack runs.
7. Keep only sanitized pass/fail results and exact candidate SHA. Inspect local
   telemetry for payload or token disclosure; never upload raw logs or JWTs.
   Stop the temporary CLI stack when finished and discard synthetic test data.
   Do not stop an unrelated running local project.

## Release decision
- [ ] All candidate CI checks and race checks pass.
- [ ] Run the actual local gateway rehearsal above; inspect logs and record
  evidence with the exact SHA, CLI/runtime versions, and pass/fail.
- [ ] Test real storage download policies, browser flows, existing cache
  transitions, membership expiry/reinstatement, and Auth abuse settings.
- [ ] Separately approve a positive-path runtime/provider check with bounded
  test credentials or an independently isolated fake provider; this rehearsal
  proves disabled/denied paths only, not model quality or upstream availability.
- [ ] On a separate hosted staging project, verify backup restoration,
  schema/grants parity, actual platform limits, dashboard settings, alerts,
  and rollback. Use synthetic accounts and no production/student data.
- [ ] Obtain explicit owner authorization before any main merge, production
  migration, or deployment. Keep PR #51 and earlier drafts unmerged until
  the release gate is satisfied. No automatic production action is added.
