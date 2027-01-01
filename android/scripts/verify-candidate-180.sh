#!/usr/bin/env bash
set -euo pipefail
umask 077
pin=android/releases/1.8.0-preflight.json
gh api repos/Subhasischem/CompChemie/actions/runs/53108044523 > "$RUNNER_TEMP/run.json"
gh api repos/Subhasischem/CompChemie/actions/runs/53108044523/artifacts > "$RUNNER_TEMP/artifacts.json"
gh api repos/Subhasischem/CompChemie/actions/artifacts/18388338249/zip > "$RUNNER_TEMP/candidate.zip"
python3 android/scripts/preflight-179.py "$pin" "$RUNNER_TEMP/run.json" "$RUNNER_TEMP/artifacts.json" "$RUNNER_TEMP/candidate.zip" "$RUNNER_TEMP"
test "$(jq -r .head_sha "$pin")" = '83fedb017b30f70169da43e0a1740f5107eb4264'
test "$(jq -r .zip_sha256 "$pin")" = '7fbd76023b875dab0a447a61d6a79fc716cdb498749da6825f01245ced2d5c19'
test "$(jq -r .apk_sha256 "$pin")" = 'ec4fd61e45c97992d21395d7134f40e2c679c305b86421aa7001e30373218d78'
jq -e '.event == "push" and .path == ".github/workflows/android.yml" and .head_branch == "main"' "$RUNNER_TEMP/run.json" >/dev/null
bash android/scripts/verify-previous-180.sh
