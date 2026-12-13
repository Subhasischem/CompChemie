#!/usr/bin/env bash
set -euo pipefail
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/android/scripts" "$tmp/sdk/build-tools/35.0.0" "$tmp/runner"
cp android/scripts/{sign-encrypted-test,encrypt-test-apk,validate-test-recipient}.sh "$tmp/android/scripts/"
cd "$tmp"
export ANDROID_HOME="$tmp/sdk" RUNNER_TEMP="$tmp/runner" TMPDIR="$tmp"
export GITHUB_REPOSITORY=Subhasischem/CompChemie GITHUB_REF=refs/heads/main GITHUB_EVENT_NAME=workflow_dispatch
export CC_CERT_SHA256=6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a
export CC_KEYSTORE_BASE64=ZHVtbXk= CC_STORE_PASSWORD=dummy CC_KEY_ALIAS=dummy CC_KEY_PASSWORD=dummy
export MOCK_ROOT="$tmp"
age-keygen -o identity 2>/dev/null
age-keygen -o wrong 2>/dev/null
export CC_TEST_AGE_RECIPIENT=$(age-keygen -y identity)
printf '%s\n' "$CC_TEST_AGE_RECIPIENT" > android/private-test-recipient.txt
printf 'unsigned dummy' > "$RUNNER_TEMP/CompChemie-Studio-1.7.9-unsigned.apk"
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
  printf 'simulated signed APK' > "$2"
elif [[ "${@: -1}" == */signed.apk ]]; then
  echo "Number of signers: ${MOCK_SIGNERS:-1}"
  echo "Signer #1 certificate SHA-256 digest: ${MOCK_CERT:-$CC_CERT_SHA256}"
else
  exit 1
fi
EOF
chmod +x sdk/build-tools/35.0.0/*
reject(){
  rm -f mock-sign-called
  if bash android/scripts/sign-encrypted-test.sh; then echo "Unexpected success"; exit 1; fi
  test ! -e encrypted-output
  test -z "$(find "$tmp" -name key.jks -o -name signed.apk -o -name aligned.apk)"
}
# Recipient rejects before mock signing.
cp android/private-test-recipient.txt good
printf '%s\n%s' "$CC_TEST_AGE_RECIPIENT" "$CC_TEST_AGE_RECIPIENT" > android/private-test-recipient.txt
reject; test ! -e mock-sign-called
cp good android/private-test-recipient.txt
# Change only checksum character, retain syntactic shape.
python3 - <<'PY'
from pathlib import Path
p=Path('android/private-test-recipient.txt')
s=p.read_text()
p.write_text(s[:-2]+('q' if s[-2]!='q' else 'p')+'\n')
PY
reject; test ! -e mock-sign-called
cp good android/private-test-recipient.txt
(CC_TEST_AGE_RECIPIENT=$(age-keygen -y wrong); export CC_TEST_AGE_RECIPIENT; reject; test ! -e mock-sign-called)
(MOCK_CERT=bad; export MOCK_CERT; reject; test -e mock-sign-called)
(MOCK_SIGNERS=2; export MOCK_SIGNERS; reject; test -e mock-sign-called)
# Force encryption failure only for the signed payload, not recipient validation.
mkdir mockbin
real_age=$(command -v age)
export REAL_AGE="$real_age"
cat > mockbin/age <<'EOF'
#!/bin/bash
for a in "$@"; do
  if [[ "$a" == */signed.apk ]]; then exit 77; fi
done
exec "$REAL_AGE" "$@"
EOF
chmod +x mockbin/age
(PATH="$tmp/mockbin:$PATH"; export PATH; reject; test -e mock-sign-called)
echo 'Forced encryption failure rejected; plaintext and keystore cleanup verified.'
# Force removal failure for the final plaintext APK. The exit trap must clean up and block output.
real_rm=$(command -v rm)
export REAL_RM="$real_rm"
cat > mockbin/rm <<'EOF'
#!/bin/bash
for a in "$@"; do
  if [[ "$a" == */signed.apk ]]; then exit 78; fi
done
exec "$REAL_RM" "$@"
EOF
chmod +x mockbin/rm
"$real_rm" mockbin/age
(PATH="$tmp/mockbin:$PATH"; export PATH; reject; test -e mock-sign-called)
echo 'Forced plaintext removal failure rejected; no artifact output.'
# Actual encryption, simulated signing; never use Android signing tools here.
bash android/scripts/sign-encrypted-test.sh | tee signing.log
test "$(find encrypted-output -type f | wc -l)" -eq 1
age -d -i identity -o recovered encrypted-output/CompChemie-1.7.9.age
test "$(cat recovered)" = 'simulated signed APK'
grep -Fx "Verified signed APK SHA-256: $(sha256sum recovered | awk '{print $1}')" signing.log
echo 'Reported signed APK checksum matches decrypted bytes.'
if age -d -i wrong encrypted-output/CompChemie-1.7.9.age >/dev/null 2>&1; then exit 1; fi
test -z "$(find "$tmp" -name key.jks -o -name signed.apk -o -name aligned.apk)"
echo 'Pipeline tests passed: multiline, bad checksum, owner mismatch, wrong certificate, multiple signers, encrypted-only round trip, wrong identity, temporary cleanup.'
