# Phase 14 activation
1. Run supabase/phase14.sql in the existing project SQL editor.
2. Create an OpenAI API project and key; configure billing and budget alerts. Never commit the secret.
3. In Supabase Edge Function Secrets set OPENAI_API_KEY. Optional OPENAI_MODEL defaults to gpt-4.1-mini; select a supported vision-capable Responses API model.
4. Deploy the complete supabase/functions/chemistry-ai directory as chemistry-ai using a supported multi-file deployment method, including index.ts and handler.mjs. Test in a separate staging project first. The function verifies the user JWT itself with Auth getUser. If the legacy gateway JWT verifier rejects current signing keys, disable that legacy check for this function only, retaining the in-function validation.
5. Test signed-out denial, verified-user request, Bengali output, image request, worksheet, quota and error handling. Use a staging Edge Function and synthetic accounts before any production deployment.
10 attempts per user per UTC day; global cost is not capped by this quota. Public signups can increase costs; monitor usage, restrict signups or configure additional global budget controls before broad release. No AI history is stored by this application. Never submit personal information in photos.

See [Phase 1.4 API security notes](CHEMISTRY_AI_API_SECURITY.md) for the request boundaries, regression tests and integration gate for the separate quota and role PRs.
