#!/usr/bin/env bash
set -euo pipefail
umask 077
for k in CC_KEYSTORE_BASE64 CC_STORE_PASSWORD CC_KEY_ALIAS CC_KEY_PASSWORD CC_CERT_SHA256; do
  if [[ -z "${!k:-}" ]]; then echo "Missing signing configuration: $k" >&2; exit 1; fi
done
expected=$(printf '%s' "$CC_CERT_SHA256" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
[[ "$expected" =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid expected certificate fingerprint"; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
printf '%s' "$CC_KEYSTORE_BASE64" | base64 --decode > "$tmp/release.jks"
unset CC_KEYSTORE_BASE64
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
apk=android/app/build/outputs/apk/release/app-release-unsigned.apk
test -f "$apk"
"$sdk/zipalign" -P 16 -f 4 "$apk" "$tmp/aligned.apk"
"$sdk/apksigner" sign --ks "$tmp/release.jks" --ks-key-alias "$CC_KEY_ALIAS" --ks-pass env:CC_STORE_PASSWORD --key-pass env:CC_KEY_PASSWORD --out "$tmp/signed.apk" "$tmp/aligned.apk"
"$sdk/apksigner" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/signature.txt"
actual=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$tmp/signature.txt" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
[[ "$actual" == "$expected" ]] || { echo "Release certificate does not match owner-approved fingerprint"; exit 1; }
grep -Fx 'Number of signers: 1' "$tmp/signature.txt"
"$sdk/aapt" dump badging "$tmp/signed.apk" > "$tmp/apk-info.txt"
grep -F "package: name='com.compchemie.studio' versionCode='176' versionName='1.7.6'" "$tmp/apk-info.txt"
mkdir -p release-output
cp "$tmp/signed.apk" release-output/CompChemie-Studio-1.7.6-release.apk
cp "$tmp/signature.txt" "$tmp/apk-info.txt" release-output/
(cd release-output && sha256sum *.apk > SHA256SUMS.txt)
echo "Owner-approved signing certificate verified."
