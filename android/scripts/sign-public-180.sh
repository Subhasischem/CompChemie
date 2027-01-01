#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$GITHUB_WORKFLOW_REF" = 'Subhasischem/CompChemie/.github/workflows/android-180-public-release.yml@refs/heads/main'
test "$GITHUB_RUN_ATTEMPT" = 1
test "$GITHUB_ACTOR" = Subhasischem
test "$CC_SIGN_TRIGGER" = Subhasischem
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_REF" = refs/heads/main
expected=6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a
test "$(printf '%s' "${CC_CERT_SHA256:?}" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')" = "$expected"
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
cd "${RUNNER_TEMP:?}"
apk=CompChemie-Studio-1.8.0-unsigned.apk
out=CompChemie-Studio-1.8.0-release.apk
identity="package: name='com.compchemie.studio' versionCode='180' versionName='1.8.0'"
echo "ec4fd61e45c97992d21395d7134f40e2c679c305b86421aa7001e30373218d78  $apk" | sha256sum -c
test -x "$sdk/apksigner"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 1' HUP INT TERM
"$sdk/aapt" dump badging "$apk" > "$tmp/info"
grep -F "$identity" "$tmp/info"
if "$sdk/apksigner" verify "$apk" > "$tmp/result" 2>&1; then exit 1; fi
grep -Fx 'DOES NOT VERIFY' "$tmp/result"
"$sdk/zipalign" -P 16 -f 4 "$apk" "$tmp/aligned.apk"
printf '%s' "${CC_KEYSTORE_BASE64:?}" | base64 --decode > "$tmp/key.jks"
unset CC_KEYSTORE_BASE64
"$sdk/apksigner" sign --ks "$tmp/key.jks" --ks-key-alias "${CC_KEY_ALIAS:?}" \
  --ks-pass env:CC_STORE_PASSWORD --key-pass env:CC_KEY_PASSWORD \
  --out "$tmp/$out" "$tmp/aligned.apk"
unset CC_KEY_ALIAS CC_STORE_PASSWORD CC_KEY_PASSWORD
rm -f "$tmp/key.jks"
test ! -e "$tmp/key.jks"
"$sdk/apksigner" verify --verbose --print-certs "$tmp/$out" > "$tmp/signature.txt"
grep -Fx 'Number of signers: 1' "$tmp/signature.txt"
grep -Fx "Signer #1 certificate SHA-256 digest: $expected" "$tmp/signature.txt"
"$sdk/aapt" dump badging "$tmp/$out" > "$tmp/apk-info.txt"
grep -F "$identity" "$tmp/apk-info.txt"
"$sdk/zipalign" -c -P 16 4 "$tmp/$out"
mkdir release-180
mv "$tmp/$out" "$tmp/signature.txt" "$tmp/apk-info.txt" release-180/
rm -rf -- "$tmp"
test ! -e "$tmp"
trap - EXIT
(cd release-180 && sha256sum "$out" | tee SHA256SUMS.txt)
