#!/usr/bin/env bash
set -euo pipefail
umask 077
# Exactly one canonical native age public recipient, including its checksum.
file="${1:?recipient file required}"
test -f "$file"
python3 - "$file" <<'PY'
import pathlib,re,sys
b=pathlib.Path(sys.argv[1]).read_bytes()
assert re.fullmatch(rb'age1[0-9a-z]{58}\n',b), 'Expected exactly one canonical public recipient line'
PY
recipient=$(cat "$file")
# Actual age parser checks Bech32 checksum and X25519 key encoding.
printf 'recipient validation' | age -r "$recipient" >/dev/null
printf '%s\n' "$recipient"
