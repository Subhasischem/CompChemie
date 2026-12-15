#!/usr/bin/env bash
# Read-only candidate validation; never sign, upload or use permanent signing secrets.
set -euo pipefail
umask 077
for k in CC_KEYSTORE_BASE64 CC_STORE_PASSWORD CC_KEY_ALIAS CC_KEY_PASSWORD; do
  [[ ! -v "$k" ]] || { echo 'Refusing preflight with signing credentials present' >&2; exit 1; }
done
test "${GITHUB_REPOSITORY:-}" = Subhasischem/CompChemie
root=$(mktemp -d)
trap 'rm -rf -- "$root"; test ! -e "$root"' EXIT
pin=android/releases/1.7.9-preflight.json
gh api repos/Subhasischem/CompChemie/actions/runs/49346145239 > "$root/run.json"
gh api repos/Subhasischem/CompChemie/actions/runs/49346145239/artifacts > "$root/artifacts.json"
gh api repos/Subhasischem/CompChemie/actions/artifacts/16787643575/zip > "$root/candidate.zip"
python3 android/scripts/preflight-179.py "$pin" "$root/run.json" "$root/artifacts.json" "$root/candidate.zip" "$root"
apk="$root/CompChemie-Studio-1.7.9-unsigned.apk"
echo "32368758cba02bc5ac39598e6ea6c28fb055a3aa92533872e805caa2e84dfa6c  $apk" | sha256sum -c
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
"$sdk/aapt" dump badging "$apk" | grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'"
if "$sdk/apksigner" verify "$apk"; then echo 'Candidate unexpectedly signed' >&2; exit 1; fi
bash android/scripts/verify-existing-release.sh
test "$(printf '%s' "${CC_CERT_SHA256:?}" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')" = '6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a'
recipient=$(bash android/scripts/validate-test-recipient.sh android/private-test-recipient.txt)
test "$recipient" = "${CC_TEST_AGE_RECIPIENT:?}"
test "$recipient" = 'age12ak9tn5fpwvpx9hl9r9dah36ygmkyx48w8feackzw5rjxdvtrffs7sd6r4'
test ! -e encrypted-output
rm -rf -- "$root"
test ! -e "$root"
trap - EXIT
echo 'PASS: exact unsigned candidate, original release, public pins and cleanup; no signing or delivery'
