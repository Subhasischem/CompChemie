#!/usr/bin/env bash
set -euo pipefail
umask 077
# Public recipient only. Private age identity never enters CI.
recipient="${1:?recipient required}"
input="${2:?input required}"
output="${3:?output required}"
[[ "$recipient" =~ ^age1[0-9a-z]{58}$ ]]
test -f "$input"
test ! -e "$output"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
age -r "$recipient" -o "$tmp/payload.age" "$input"
test -s "$tmp/payload.age"
head -c 21 "$tmp/payload.age" | grep -Fx 'age-encryption.org/v1'
mv "$tmp/payload.age" "$output"
