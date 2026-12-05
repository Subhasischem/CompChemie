# Phase 17.6.3 — signed update acceptance

Baseline: installed signed Studio 1.7.6 (176). Candidate: 1.7.7 (177), same com.compchemie.studio package and owner-approved certificate. No web or database changes.

1. Record existing Progress counts, bookmarks and saved worksheets in the same browser profile. Back up owned learning records only if the local snapshot is the intended replacement for the cloud snapshot. Keep separate exports where available.
2. Manually dispatch android-release.yml on main and review/approve the android-release environment. Require successful assemble, lint, test task and signing checks. Download only the signed release artifact, never the debug APK. Verify SHA256SUMS.txt and compare signature.txt with the approved certificate; check apk-info.txt for version 177 and package identity.
3. Open the signed APK on the device. Accept Update, not uninstall. Stop on any signature conflict or installation failure. Never clear app or browser data.
4. Verify Android launcher version 1.7.7. Open the same browser/profile; compare progress, bookmarks, saved worksheets and account/classroom records to baseline. Test cached chapter access and scoring in airplane mode with Wi-Fi off, then reconnect and test PDF preview/save/share and cloud access.
5. Record actual results and discrepancies. Do not restore or upload over unexpected missing records until investigated. A successful build is not proof of on-device update compatibility. Keep signing secrets and backups private.
