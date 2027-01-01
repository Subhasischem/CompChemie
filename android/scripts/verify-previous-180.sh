#!/usr/bin/env bash
set -euo pipefail
umask 077
test "${GITHUB_REPOSITORY:?}" = Subhasischem/CompChemie
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
sdk="${ANDROID_HOME:-$ANDROID_SDK_ROOT}/build-tools/35.0.0"
apk=CompChemie-Studio-1.7.9-release.apk
cd "$dir"
curl --fail --silent --show-error --location --retry 3 --proto '=https' --proto-redir '=https' \
  "https://github.com/Subhasischem/CompChemie/releases/download/android-v1.7.9/$apk" -o "$apk"
echo "ae8d690949e3a432bae3bcd7cef4011444c8b64edc3d2b398dce394865a7248e  $apk" | sha256sum -c
"$sdk/apksigner" verify --verbose --print-certs "$apk" > actual-signature
grep -Fx 'Number of signers: 1' actual-signature
grep -Fx 'Signer #1 certificate SHA-256 digest: 6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a' actual-signature
"$sdk/aapt" dump badging "$apk" > actual-info
grep -F "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'" actual-info
