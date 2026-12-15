#!/usr/bin/env bash
set -euo pipefail
umask 077
input=$(realpath "$1")
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
mkdir -p "$root/android/scripts" "$root/sdk/build-tools/35.0.0" "$root/runner" "$root/mockbin" "$root/scratch"
cp android/scripts/{sign-corrected-179,encrypt-test-apk,validate-test-recipient}.sh "$root/android/scripts/"
cp android/private-test-recipient.txt "$root/android/"
cd "$root"
export ANDROID_HOME="$root/sdk" RUNNER_TEMP="$root/runner" TMPDIR="$root/scratch" MOCK_ROOT="$root"
export GITHUB_REPOSITORY=Subhasischem/CompChemie GITHUB_REF=refs/heads/main GITHUB_EVENT_NAME=workflow_dispatch
export GITHUB_ACTOR=Subhasischem GITHUB_TRIGGERING_ACTOR=Subhasischem CC_ACTIVATION_ENABLED=enabled
export CC_OWNER_APPROVAL=SIGN-179:16787643575:32368758cba02bc5ac39598e6ea6c28fb055a3aa92533872e805caa2e84dfa6c
export CC_CERT_SHA256=6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a
export CC_KEYSTORE_BASE64=ZHVtbXk= CC_STORE_PASSWORD=dummy CC_KEY_ALIAS=dummy CC_KEY_PASSWORD=dummy
export CC_TEST_AGE_RECIPIENT=$(cat android/private-test-recipient.txt)
apk="$RUNNER_TEMP/CompChemie-Studio-1.7.9-unsigned.apk"
cp "$input" "$apk"
echo "32368758cba02bc5ac39598e6ea6c28fb055a3aa92533872e805caa2e84dfa6c  $apk" | sha256sum -c
cat > sdk/build-tools/35.0.0/aapt <<'EOF'
#!/bin/bash
echo "package: name='com.compchemie.studio' versionCode='179' versionName='1.7.9'"
EOF
cat > sdk/build-tools/35.0.0/zipalign <<'EOF'
#!/bin/bash
cp "${@: -2:1}" "${@: -1}"
EOF
cat > sdk/build-tools/35.0.0/apksigner <<'EOF'
#!/bin/bash
set -eu
if [[ "$1" == sign ]]; then
  touch "$MOCK_ROOT/mock-sign-called"
  while [[ "$1" != --out ]]; do shift; done
  printf 'dummy signed payload only' > "$2"
elif [[ "${@: -1}" == */signed.apk ]]; then
  echo "Number of signers: ${MOCK_SIGNERS:-1}"
  echo "Signer #1 certificate SHA-256 digest: ${MOCK_CERT:-$CC_CERT_SHA256}"
else
  exit 1
fi
EOF
chmod +x sdk/build-tools/35.0.0/*
reject(){
  local name="$1" reached="$2"; shift 2
  rm -f mock-sign-called
  if env "$@" bash android/scripts/sign-corrected-179.sh; then echo "Unexpected success: $name"; exit 1; fi
  test ! -e encrypted-output
  test -z "$(find "$TMPDIR" -mindepth 1 -print -quit)"
  if [[ "$reached" == yes ]]; then test -e mock-sign-called; else test ! -e mock-sign-called; fi
  echo "PASS: $name"
}
reject repository no GITHUB_REPOSITORY=wrong
reject ref no GITHUB_REF=refs/heads/wrong
reject event no GITHUB_EVENT_NAME=pull_request
reject activation no CC_ACTIVATION_ENABLED=disabled
reject approval no CC_OWNER_APPROVAL=wrong
reject actor no GITHUB_ACTOR=wrong
reject triggering_actor no GITHUB_TRIGGERING_ACTOR=wrong
reject certificate_pin no CC_CERT_SHA256=wrong
reject recipient_pin no CC_TEST_AGE_RECIPIENT=wrong
reject missing_dummy_credential no CC_KEYSTORE_BASE64=
printf tampered >> "$apk"
reject actual_apk_digest no
cp "$input" "$apk"
reject wrong_signed_certificate yes MOCK_CERT=wrong
reject multiple_signers yes MOCK_SIGNERS=2
export REAL_AGE=$(command -v age) REAL_RM=$(command -v rm)
cat > mockbin/age <<'EOF'
#!/bin/bash
for a in "$@"; do
  if [[ "$a" == */signed.apk ]]; then exit 77; fi
done
exec "$REAL_AGE" "$@"
EOF
chmod +x mockbin/age
reject encryption_failure yes PATH="$root/mockbin:$PATH"
rm mockbin/age
cat > mockbin/rm <<'EOF'
#!/bin/bash
for a in "$@"; do
  if [[ "$a" == */signed.apk ]]; then exit 78; fi
done
exec "$REAL_RM" "$@"
EOF
chmod +x mockbin/rm
reject plaintext_cleanup_failure yes PATH="$root/mockbin:$PATH"
rm -f mock-sign-called
bash android/scripts/sign-corrected-179.sh | tee "$root/simulation.log"
test -e mock-sign-called
test "$(find encrypted-output -mindepth 1 | wc -l)" -eq 1
test -f encrypted-output/CompChemie-1.7.9.age
test ! -L encrypted-output/CompChemie-1.7.9.age
head -c 21 encrypted-output/CompChemie-1.7.9.age | grep -Fx 'age-encryption.org/v1'
test -z "$(find "$TMPDIR" -mindepth 1 -print -quit)"
grep -Fx "Verified signed APK SHA-256: $(printf 'dummy signed payload only' | sha256sum | cut -d' ' -f1)" simulation.log
rm -rf encrypted-output
test ! -e encrypted-output
echo 'PASS: encrypted-only simulated success; no delivery'
echo '16 operational script scenarios passed'
