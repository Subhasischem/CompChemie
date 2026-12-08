#!/usr/bin/env bash
set -euo pipefail
umask 077
dir="$HOME/compchemie-signing"
mkdir -p "$dir"
key="$dir/compchemie-release.jks"
if [[ -e "$key" ]]; then echo "Existing key found. Refusing to overwrite."; exit 1; fi
keytool -genkeypair -keystore "$key" -storetype JKS -alias compchemie-release -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=CompChemie Studio"
keytool -list -v -keystore "$key" -alias compchemie-release
base64 < "$key" | tr -d '\n' > "$dir/keystore-base64.txt"
printf '\nPrivate key and encoded copy saved in %s. Never upload to repository or chat. Back up the key securely.\n' "$dir"
