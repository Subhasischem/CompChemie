#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=Subhasischem/CompChemie
test "${GITHUB_REPOSITORY:-}" = "$repo"
test "${GITHUB_REF:-}" = refs/heads/main
mode="${MODE:-audit}"
[[ "$mode" = audit || "$mode" = delete ]]
id=16144695072
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
gh api --paginate "repos/$repo/actions/artifacts?per_page=100" --jq '.artifacts[] | [.id,.name,.size_in_bytes,.expired,.workflow_run.head_sha] | @tsv'
endpoint="repos/$repo/actions/artifacts/$id"
gh api "$endpoint" > "$tmp/meta"
jq -e '.id==16144695072 and .name=="github-pages" and .size_in_bytes==395252308 and .expired==false and .workflow_run.head_sha=="7aa5e9964cfd49d57566e27bfda41bafa73e1773"' "$tmp/meta" >/dev/null
# Ensure a separate latest deployment exists; never delete it.
gh api --paginate "repos/$repo/actions/artifacts?name=github-pages&per_page=100" --jq '.artifacts[] | select(.id != 16144695072 and .expired == false and .workflow_run.head_sha == "d67ad23fe380551c1713719ec413c9a3965bc141") | .id' > "$tmp/current"
grep -qx 16236972159 "$tmp/current"
node - <<'NODE' > "$tmp/names.json"
const fs=require('fs'),vm=require('vm');const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
console.log(JSON.stringify([...new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip'])]));
NODE
gh api "$endpoint/zip" > "$tmp/legacy.zip"
count="$(python3 scripts/inspect_legacy_artifact.py "$tmp/legacy.zip" "$tmp/names.json")"
echo "Known protected paths in historical artifact: $count"
if [[ "$mode" = audit ]]; then exit 0; fi
test "${CONFIRM:-}" = "DELETE VERIFIED LEGACY PAGES ARTIFACT 16144695072"
test "${BACKUP_CONFIRMED:-}" = true
test "$count" -gt 0
gh api "$endpoint" > "$tmp/recheck"
cmp "$tmp/meta" "$tmp/recheck"
gh api --method DELETE "$endpoint"
# A successful DELETE is HTTP 204; verify absence in fully paginated inventory.
gh api --paginate "repos/$repo/actions/artifacts?per_page=100" --jq '.artifacts[].id' > "$tmp/remaining"
if grep -qx "$id" "$tmp/remaining"; then exit 1; fi
grep -qx 16236972159 "$tmp/remaining"
echo 'Verified legacy artifact removed; sanitized deployment artifact retained.'
