# Phase 14 activation
1. Run supabase/phase14.sql, then supabase/ai-global-quota.sql in staging. See [AI shared quota rollout](../docs/ai-global-quota.md) before deploying to production.
2. Create an OpenAI API project and key; configure billing and budget alerts. Never commit the secret.
3. In Supabase Edge Function Secrets set OPENAI_API_KEY and CC_AI_GLOBAL_DAILY_LIMIT (a positive integer from 1 to 10000; missing or invalid pauses AI). Optional OPENAI_MODEL defaults to gpt-4.1-mini; select a supported vision-capable Responses API model.
4. Deploy supabase/functions/chemistry-ai/index.ts as chemistry-ai via dashboard editor. The function verifies the user JWT itself with Auth getUser. If the legacy gateway JWT verifier rejects current signing keys, disable that legacy check for this function only, retaining the in-function validation.
5. Test signed-out denial, verified-user request, Bengali output, image request, worksheet, quota and error handling. No live backend test is possible before deployment.
10 attempts per user per UTC day plus a shared UTC-day request ceiling. This is not a monetary spending cap; configure provider cost monitoring and budget controls before broad release. No AI history is stored by this application. Never submit personal information in photos.
