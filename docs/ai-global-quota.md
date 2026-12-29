# AI shared daily request ceiling

The existing per-user limit (10 attempts per UTC day) is retained. A new global daily reservation is atomic across accounts and simultaneous requests. Only the server-side service role may call the reservation RPC. A reservation is consumed before contacting the AI provider, including on timeout or upstream error; this is conservative because the provider may have already processed the request.

## Staging rollout (before production)
1. Confirm the AI function is not funded/active during the migration and inspect current SQL deployment. Apply `supabase/ai-global-quota.sql` after `phase14.sql` in staging.
2. Run `supabase/ai-global-quota-test.sql` on an isolated staging database with no AI traffic that UTC day. The test creates synthetic users and rolls back. Do not run the test in production.
3. Run `node --test tests/ai-global-quota.cjs` (Node 22.15+ or 24). These mocked Edge Function tests do not call Supabase or OpenAI.
4. Deploy the updated `chemistry-ai` function, then set the Edge Function secret `CC_AI_GLOBAL_DAILY_LIMIT` to a positive integer (1–10000). For a controlled pilot, choose a small ceiling based on the actual model, image and token costs. Missing, zero, or malformed values pause provider access.
5. Validate a teacher/member and administrator flow, unpaid/expired accounts, the 10-per-user cap, the shared cap across separate accounts, and concurrent reservations at the last slot in staging. Confirm the old deployed function is no longer serving traffic before enabling billing.
6. Apply the migration and deploy the updated function in production only after approval and staging acceptance. Set provider budget alerts and usage monitoring separately. Set the secret to 0 to pause AI; never restore the previous unbounded function while billing is active.

A request ceiling is **not** a monetary spending cap. Provider/model prices, tokens, retries and other API consumers can change total spend. The ceiling resets at midnight UTC. No prices, role entitlements, existing learning content, frontend or Android application are changed. Existing requests on the migration day before deployment are not counted by the new global meter; use a fresh UTC day or a conservative initial limit.
