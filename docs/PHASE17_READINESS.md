# Phase 17 release readiness — baseline
Baseline commit: 945e72c18d72d3c7316619a281be0b4127a509c9. Pages build succeeded; Android workflow is a one-byte placeholder. No unpacked Android project is present, but CompChemie_Phase5_Android_Project.zip exists and must be inspected before choosing a rebuild approach. Do not delete it or any question banks.
## Independent release gates
- 17.0: static syntax and asset checks, existing exam and offline engine tests in CI.
- 17.1: review RLS and security-definer RPCs; test with an owner, two separate students and an unrelated account. Reject direct exam-table reads/writes, answer-key access, other students' grades, unauthorised classroom operations and draft publication leaks. Test sign-out, account deletion and membership retention. Confirm API budget and abuse controls. Use synthetic data only.
- 17.2: inspect original source pages before changing crop coordinates; verify questions, options, figures, answer keys and linked passages. Keep incomplete items excluded and preserve originals. Check redistribution permissions for source question banks before public release.
- 17.3: real mobile tests for long questions, keyboard, zoom, accessibility, focus, print, and low-memory devices.
- 17.4: verify all cache references, update/rollback behavior, old cache storage, offline startup and interrupted downloads. Do not clear student learning data.
- 17.5: add browser and database integration tests; existing static checks do not validate SQL execution, permissions, visual rendering or numerical correctness beyond tested cases.
- 17.6: inspect archived Android project, establish supported build toolchain, produce debug APK, test install and online/offline behavior. Release signing is a separate owner-controlled step; never commit signing keys.
- 17.7: require all critical gates to pass before production sign-off.
## Baseline risks
Public practice answer keys are intentionally public and not secure exam inputs. Existing timed exams use private server-side keys but lack real student integration tests. Reports use browser printing; PDF output unverified. Existing membership guards and cascading deletes require privacy/retention review. Notification feed is refresh-based, not push. Online AI is billing-blocked and should not be relied upon. No claim of independent security audit or production readiness is made.
## Deployment
Each subphase should use a small commit and check Pages separately from CI. The current invalid Android workflow is retained for inspection until 17.6. No database migration is required for 17.0.
