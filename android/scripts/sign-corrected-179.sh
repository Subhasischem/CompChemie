#!/usr/bin/env bash
set -euo pipefail
umask 077
test "${GITHUB_REPOSITORY:-}" = Subhasischem/CompChemie
test "${GITHUB_REF:-}" = refs/heads/main
test "${GITHUB_EVENT_NAME:-}" = workflow_dispatch
# Activation requires a separate reviewed change; cannot execute this draft.
test "${CC_ACTIVATION_ENABLED:-}" = enabled
test "${CC_OWNER_APPROVAL:-}" = "SIGN-179:16787643575:32368758cba02bc5ac39598e6ea6c28fb055a3aa92533872e805caa2e84dfa6c"
test "${GITHUB_ACTOR:-}" = Subhasischem
test "${GITHUB_TRIGGERING_ACTOR:-}" = Subhasischem
expected=6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a
configured=$(printf '%s' "${CC_CERT_SHA256:?}" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
test "$configured" = "$expected"
recipient=$(bash android/scripts/validate-test-recipient.sh android/private-test-recipient.txt)
test "$recipient" = "${CC_TEST_AGE_RECIPIENT:?Owner environment recipient not configured}"
test "$recipient" = "age12ak9tn5fpwvpx9hl9r9dah36ygmkyx48w8feackzw5rjxdvtrffs7sd6r4"
for k in CC_KEYSTORE_BASE64 CC_STORE_PASSWORD CC_KEY_ALIAS CC_KEY_PASSWORD; do
  test -n "${!k:-}"
done
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
apk="$RUNNER_TEMP/CompChemie-Studio-1.7.9-unsigned.apk"
test -f "$apk"
echo "32368758cba02bc5ac39598e6ea6c28fb055a3aa92533872e805caa2e84dfa6c  $apk" | sha256sum -c
test ! -e encrypted-output
"$sdk/aapt" dump badging "$apk" | grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'"
if "$sdk/apksigner" verify "$apk" >/dev/null 2>&1; then exit 1; fi
tmp=$(mktemp -d)
cleanup(){
  status=$?
  trap - EXIT
  if ! rm -rf -- "$tmp" || test -e "$tmp"; then
    echo 'Temporary cleanup failed; refusing artifact delivery' >&2
    status=1
  fi
  if test "$status" -ne 0; then
    rm -rf -- encrypted-output
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
printf '%s' "$CC_KEYSTORE_BASE64" | base64 --decode > "$tmp/key.jks"
unset CC_KEYSTORE_BASE64
"$sdk/zipalign" -P 16 -f 4 "$apk" "$tmp/aligned.apk"
"$sdk/apksigner" sign --ks "$tmp/key.jks" --ks-key-alias "$CC_KEY_ALIAS" --ks-pass env:CC_STORE_PASSWORD --key-pass env:CC_KEY_PASSWORD --out "$tmp/signed.apk" "$tmp/aligned.apk"
rm -f "$tmp/key.jks"
unset CC_STORE_PASSWORD CC_KEY_PASSWORD CC_KEY_ALIAS
"$sdk/apksigner" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/signature.txt"
grep -Fx 'Number of signers: 1' "$tmp/signature.txt"
actual=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$tmp/signature.txt" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
test "$actual" = "$expected"
"$sdk/aapt" dump badging "$tmp/signed.apk" | grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'"
bash android/scripts/encrypt-test-apk.sh "$recipient" "$tmp/signed.apk" "$tmp/CompChemie-1.7.9.age"
signed_hash=$(sha256sum "$tmp/signed.apk" | awk '{print $1}')
[[ "$signed_hash" =~ ^[0-9a-f]{64}$ ]]
rm -f -- "$tmp/signed.apk" "$tmp/aligned.apk" "$tmp/key.jks"
test ! -e "$tmp/signed.apk"
test ! -e "$tmp/aligned.apk"
test ! -e "$tmp/key.jks"
mkdir -m 700 encrypted-output
mv "$tmp/CompChemie-1.7.9.age" encrypted-output/CompChemie-1.7.9.age
test "$(find encrypted-output -mindepth 1 | wc -l)" -eq 1
test -f encrypted-output/CompChemie-1.7.9.age
test ! -L encrypted-output/CompChemie-1.7.9.age
head -c 21 encrypted-output/CompChemie-1.7.9.age | grep -Fx "age-encryption.org/v1"
printf 'Verified signed APK SHA-256: %s\n' "$signed_hash"
sha256sum encrypted-output/CompChemie-1.7.9.age
echo 'Original certificate matched; encrypted-only output verified.'
