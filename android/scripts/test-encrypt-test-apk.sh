#!/usr/bin/env bash
set -euo pipefail
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
age-keygen -o "$tmp/identity" 2>/dev/null
recipient=$(age-keygen -y "$tmp/identity")
printf 'dummy APK bytes only\n' > "$tmp/dummy.apk"
bash android/scripts/encrypt-test-apk.sh "$recipient" "$tmp/dummy.apk" "$tmp/test.age"
age -d -i "$tmp/identity" -o "$tmp/recovered" "$tmp/test.age"
cmp "$tmp/dummy.apk" "$tmp/recovered"
age-keygen -o "$tmp/wrong" 2>/dev/null
if age -d -i "$tmp/wrong" "$tmp/test.age" >/dev/null 2>&1; then exit 1; fi
if bash android/scripts/encrypt-test-apk.sh invalid "$tmp/dummy.apk" "$tmp/invalid.age"; then exit 1; fi
test ! -e "$tmp/invalid.age"
if bash android/scripts/encrypt-test-apk.sh "$recipient" "$tmp/missing" "$tmp/missing.age"; then exit 1; fi
test ! -e "$tmp/missing.age"
if bash android/scripts/encrypt-test-apk.sh "$recipient" "$tmp/dummy.apk" "$tmp/test.age"; then exit 1; fi
python3 - "$tmp/test.age" "$tmp/tampered.age" <<'PY'
import sys,pathlib
b=bytearray(pathlib.Path(sys.argv[1]).read_bytes())
b[-1]^=1
pathlib.Path(sys.argv[2]).write_bytes(b)
PY
if age -d -i "$tmp/identity" "$tmp/tampered.age" >/dev/null 2>&1; then exit 1; fi
echo 'Encryption tests passed: round trip, wrong key, invalid recipient, missing input, overwrite refusal, tamper rejection.'
