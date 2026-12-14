# Phase 2.7.3B — Centralized version infrastructure

## Scope and state

This isolated draft is based on production main eb6a42db21e57d504889693b530910321f1ab6ec, not PR #9. The Android candidate build consumes root version.json: versionName 1.7.10 and monotonically increasing versionCode 180, above the device-tested private 1.7.9 / 179. This is not a published version.

The web target version is independently declared as planned, not deployed. The actual historical footer still says 1.7.4; it is a known stale label, not evidence of the deployed web revision. The active shell identifier remains compchemie-shell-1.7.15 and the planned next cache revision is 16; neither represents the Android package version. The data cache identity and all local-storage keys remain unchanged.

## Validation

Run node scripts/version-config.cjs and node --test tests/version-config.test.cjs. Both quality and Android CI execute these checks. Android debug/release build QA derives the expected package version from the canonical configuration; original 1.7.8 release verification remains pinned. The JavaScript stable version comparator compares numeric components independently of Android versionCode, including 1.7.10 > 1.7.9 and 1.7.10 < 1.8.0. The native Java UpdatePolicy has not yet been migrated.

## Remaining gates (do not merge this draft)

- 2.7.3C: derive native workspace label and update-checker installed version from actual package metadata, not duplicate literals.
- 2.7.3D: activate planned web version and next shell cache revision in one coherent change, validate the public-shell allowlist, preserve access-gate network-only behavior, local data and service-worker lifecycle. Do not clear storage.
- 2.7.3E: implement native semantic version comparison, retain strict official release asset checks and invalidate stale cached update results on package upgrade.
- Review the old ordinary release workflow: its naming/validation remains deliberately pinned to 1.7.8 and must not be invoked for a maintenance candidate. The 1.7.9 encrypted laboratory must remain pinned to its audited candidate; a new signing workflow or guarded candidate-specific path will require separate review.
- 2.7.3F: prepare exact unsigned 1.7.10 candidate, verify bytes and provenance, and verify all CI. No permanent signing or publication in this stage.
- 2.7.3G: require separate owner authorization before signing; repeat encrypted-only delivery and physical-device in-place update tests. Public release requires separate approval.

Never merge PR #9 as part of this work. Preserve original release ID 470551739, assets, credentials, membership restrictions and private data. No database migrations or public deployments are part of this draft.
