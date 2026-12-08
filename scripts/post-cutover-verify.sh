#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=Subhasischem/CompChemie
root=4fa230ea6e8844df3fbe694307bb638933e99234
original=e9c4054081de2ada3c21ac410dc870d0ede2a709
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
test "$(git remote get-url origin)" = "https://github.com/$repo"
test "$(git rev-parse --is-shallow-repository)" = false
snapshot() { git ls-remote --refs origin 'refs/heads/*' 'refs/tags/*' 'refs/pull/*' | sort -k2; }
snapshot > "$tmp/before"
printf '%s\trefs/heads/main\n%s\trefs/tags/android-v1.7.8\n' "$(git rev-parse HEAD)" "$root" > "$tmp/expected"
cmp "$tmp/expected" "$tmp/before"
test "$(git rev-list --max-parents=0 HEAD)" = "$root"
test "$(git rev-parse "$root^{tree}")" = 7e64df3e3f7a4665a1c999b8c54d7eb217c0fb32
node scripts/history-exposure-audit.cjs "$tmp/before"
# Check all known protected names throughout newly reachable history.
node - <<'NODE'
const fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
const names=new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip']);
assert.equal(names.size,151);
for(const p of cp.execFileSync('git',['log','--full-history','--format=','--name-only','HEAD'],{encoding:'utf8'}).split('\n')) assert(!names.has(p.split('/').pop()),'Protected path reachable');
console.log('Known protected paths absent from reachable main history.');
NODE
CC_EXPECT_SHELL=yes node scripts/check-bank-layout.cjs
node scripts/build-public-shell.cjs
gh api "repos/$repo/releases/470551739" > "$tmp/release.json"
node scripts/history-release-verify.cjs < "$tmp/release.json" > "$tmp/release-verified"
# Parse explicit tab separators; only known asset names and original release URL accepted.
jq -r '.assets[] | [.name,.digest,.browser_download_url] | @tsv' "$tmp/release.json" > "$tmp/assets"
while IFS="$(printf '\t')" read -r name digest url; do
  test "$url" = "https://github.com/$repo/releases/download/android-v1.7.8/$name"
  curl --fail --silent --show-error --location --retry 3 --proto '=https' --proto-redir '=https' "$url" -o "$tmp/$name"
  test "$(sha256sum "$tmp/$name" | cut -d' ' -f1)" = "${digest#sha256:}"
  echo "Downloaded checksum verified: $name"
done < "$tmp/assets"
test "$(wc -l < "$tmp/assets")" -eq 4
# The APK digest is identical to the previously certificate-verified original.
: "${ARCHIVE_TOKEN:?Missing archive credential}"
export GH_TOKEN="$ARCHIVE_TOKEN"
target=Subhasischem/CompChemie-Private-Archive
test "$(gh api "repos/$target" --jq '.private')" = true
test "$(gh api "repos/$target" --jq '.full_name')" = "$target"
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.helper
export GIT_CONFIG_VALUE_0='!f() { if [ "$1" = get ]; then printf "username=x-access-token\npassword=%s\n" "$ARCHIVE_TOKEN"; fi; }; f'
export GIT_TERMINAL_PROMPT=0
git clone --mirror "https://github.com/$target.git" "$tmp/archive.git"
git -C "$tmp/archive.git" fsck --full
while read -r sha ref; do
  test "$(git -C "$tmp/archive.git" rev-parse "$ref")" = "$sha"
done <<'REFS'
e9c4054081de2ada3c21ac410dc870d0ede2a709 refs/heads/main
768e723548c0f3e8cb50063aaad12ac503f48b36 refs/heads/deploy-ncert-v092
79144834903b32b6aac745034d136dfaefd26c6f refs/heads/deploy-organic-v091
40244be9da3566ee87b1299ca32dfc06ef752148 refs/heads/deploy-physical-v093
3322e30683df7190dd034d3a5c08527f04ecf349 refs/heads/deploy-pyq-v085
03e5a49c713f249fe644a7f04fe7e606a87f58a9 refs/heads/fix-question-display-v094
ef1220662f0afba099cbf0098f8735b62724ba93 refs/heads/phase10-premium-v100
caa5dd24201a34c28c37c9c9d8c12d1dbb6eb10d refs/tags/android-v1.7.8
REFS
while IFS="$(printf '\t')" read -r name digest url; do
  git -C "$tmp/archive.git" show "refs/heads/release-binary-backup:android-v1.7.8/$name" > "$tmp/archive-asset"
  cmp "$tmp/archive-asset" "$tmp/$name"
done < "$tmp/assets"
unset ARCHIVE_TOKEN GH_TOKEN GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0
snapshot > "$tmp/after"
cmp "$tmp/before" "$tmp/after"
echo 'POST-CUTOVER VERIFIED: clean reachable history, four live asset bytes, original private refs and binary archive; no ref changes.'
