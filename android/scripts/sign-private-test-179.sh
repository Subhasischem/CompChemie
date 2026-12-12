#!/usr/bin/env bash
# Owner-local only. Never run with production keys in public CI.
set -euo pipefail
umask 077
test "$#" -eq 3 || { echo "Usage: $0 VERIFIED_UNSIGNED_APK OWNER_KEYSTORE OUTPUT_DIRECTORY"; exit 1; }
test -z "${GITHUB_ACTIONS:-}" || { echo "Local signing only"; exit 1; }
apk="$1"; ks="$2"; out="$3"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}/build-tools/35.0.0"
test -f "$apk"; test -f "$ks"; test ! -e "$out"
expected=6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a
"$sdk/aapt" dump badging "$apk" | grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'"
if "$sdk/apksigner" verify "$apk" >/dev/null 2>&1; then echo "Input already signed"; exit 1; fi
actual_hash=$(sha256sum "$apk" | cut -d\x27 \x27 -f1)
read -r -p "Enter the reviewed CI artifact SHA-256 digest: " reviewed_hash
[[ "$reviewed_hash" =~ ^[0-9a-f]{64}$ ]]
test "$actual_hash" = "$reviewed_hash"
read -r -p "Hash matched. Type SIGN-179 to proceed: " approval
test "$approval" = SIGN-179
read -r -p "Enter your existing key alias: " alias
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
"$sdk/zipalign" -P 16 -f 4 "$apk" "$tmp/aligned.apk"
# apksigner prompts for passwords locally; never supply secrets as command arguments.
"$sdk/apksigner" sign --ks "$ks" --ks-key-alias "$alias" --out "$tmp/signed.apk" "$tmp/aligned.apk"
"$sdk/apksigner" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/signature.txt"
grep -Fx 'Number of signers: 1' "$tmp/signature.txt"
actual=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$tmp/signature.txt" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
test "$actual" = "$expected"
"$sdk/aapt" dump badging "$tmp/signed.apk" > "$tmp/apk-info.txt"
grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'" "$tmp/apk-info.txt"
mkdir -m 700 "$out"
cp "$tmp/signed.apk" "$out/CompChemie-Studio-1.7.9-private-test.apk"
cp "$tmp/signature.txt" "$tmp/apk-info.txt" "$out/"
(cd "$out" && sha256sum *.apk > SHA256SUMS.txt && sha256sum -c SHA256SUMS.txt)
echo "Verified owner-local signed candidate. Do not publish or upload."
