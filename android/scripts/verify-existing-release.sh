#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=Subhasischem/CompChemie
test "${GITHUB_REPOSITORY:-}" = "$repo"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
gh api "repos/$repo/releases/470551739" > "$tmp/release.json"
node scripts/history-release-verify.cjs < "$tmp/release.json"
jq -r '.assets[] | [.name,.digest,.browser_download_url] | @tsv' "$tmp/release.json" > "$tmp/assets"
while IFS="$(printf '\t')" read -r name digest url; do
  test "$url" = "https://github.com/$repo/releases/download/android-v1.7.8/$name"
  curl --fail --silent --show-error --location --retry 3 --proto '=https' --proto-redir '=https' "$url" -o "$tmp/$name"
  test "$(sha256sum "$tmp/$name" | cut -d' ' -f1)" = "${digest#sha256:}"
  echo "Verified original asset checksum: $name"
done < "$tmp/assets"
test "$(wc -l < "$tmp/assets")" -eq 4
apk="$tmp/CompChemie-Studio-1.7.8-release.apk"
"$sdk/apksigner" verify --verbose --print-certs "$apk" > "$tmp/actual-signature"
grep -Fx 'Number of signers: 1' "$tmp/actual-signature"
fingerprint(){ sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$1" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]'; }
actual="$(fingerprint "$tmp/actual-signature")"
expected="$(fingerprint "$tmp/signature.txt")"
[[ "$actual" =~ ^[0-9a-f]{64}$ ]]
test "$actual" = "$expected"
"$sdk/aapt" dump badging "$apk" > "$tmp/actual-info"
grep -F "package: name='com.compchemie.studio' versionCode='178' versionName='1.7.8'" "$tmp/actual-info"
grep -F "package: name='com.compchemie.studio' versionCode='178' versionName='1.7.8'" "$tmp/apk-info.txt"
echo 'Original APK signature, published certificate, package, version and four asset hashes verified. No signing secrets used.'
