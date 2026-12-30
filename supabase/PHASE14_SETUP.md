# Integrated Chemistry AI staging activation

Follow [Phase 1.6 release candidate](../docs/SECURITY_PHASE1_6_RELEASE.md) before any deployment. Keep production AI paused until approved.
1. Verify staging schema and apply phase14.sql (if not already applied), then ai-global-quota.sql and workspace-role.sql after their documented prerequisites. Apply classroom privacy and security audit migrations in the listed order.
2. Configure OpenAI API project billing alerts and budget controls separately. Never commit secrets.
3. Configure Supabase Edge Function Secrets: OPENAI_API_KEY, CC_AI_GLOBAL_DAILY_LIMIT (integer 1–10000; missing, zero or invalid pauses AI). OPENAI_MODEL defaults to gpt-4.1-mini; select a supported vision model.
4. Stage the complete chemistry-ai directory including index.ts, handler.mjs and security-telemetry.mjs. Keep JWT verification; if the legacy gateway rejects current signing keys, review gateway settings separately and retain in-function Auth getUser validation.
5. Test synthetic accounts, role denial, both quotas, English/Bengali, genuine images, timeout, telemetry, and rollback in staging.
The ten-per-user UTC-day quota plus global request ceiling is not a monetary cap. Reserve before provider work; failures may still consume reservations. Never reactivate an old unbounded endpoint. No AI history is stored by this application; avoid personal information in photos.
