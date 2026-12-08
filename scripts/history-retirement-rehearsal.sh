#!/usr/bin/env bash
set -euo pipefail
umask 077
mode="${1:-audit}"
[[ "$mode" = audit || "$mode" = rehearsal ]]
test "$(git rev-parse --is-shallow-repository)" = false
test "$(git remote get-url origin)" = https://github.com/Subhasischem/CompChemie
test -z "$(git status --porcelain)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git ls-remote --refs origin 'refs/heads/*' 'refs/tags/*' 'refs/pull/*' | sort -k2 > "$tmp/public-refs"
test -s "$tmp/public-refs"
test "$(awk '$2=="refs/heads/main"{print $1}' "$tmp/public-refs")" = "$(git rev-parse HEAD)"
# Fetch all public references into disposable local namespace, including PR refs.
while read -r sha ref; do
  git fetch --no-tags origin "$ref:refs/cc-audit/${ref#refs/}"
  test "$(git rev-parse "refs/cc-audit/${ref#refs/}")" = "$sha"
done < "$tmp/public-refs"
node scripts/history-exposure-audit.cjs "$tmp/public-refs"
git ls-remote --refs origin 'refs/heads/*' 'refs/tags/*' 'refs/pull/*' | sort -k2 > "$tmp/public-refs-end"
cmp "$tmp/public-refs" "$tmp/public-refs-end"
if [[ "$mode" = audit ]]; then exit 0; fi
: "${ARCHIVE_TOKEN:?Missing private archive token}"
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
done < "$tmp/public-refs"
echo 'Every current public ref has an exact private archived counterpart.'
while read -r hash name; do
  actual="$(git -C "$tmp/archive.git" show "refs/heads/release-binary-backup:android-v1.7.8/$name" | sha256sum | cut -d' ' -f1)"
  test "$actual" = "$hash"
done <<'HASHES'
fdba1538cfc488655f04ee785274966ceaa88b2fc3787f361bf5047192931a9d apk-info.txt
fe8fa0f152f1890280613014b2363e57c622c19f099688506395177d385f2ce1 CompChemie-Studio-1.7.8-release.apk
8856c132be97a7ad82e8506e7b5656ebc610c4e3b790e696778298426252cf30 SHA256SUMS.txt
3f3dd31ea3f42b7eef9552df7a0e359553070d04b9685094e100fa8630db0082 signature.txt
HASHES
echo 'Four private release assets match published SHA-256 digests.'
unset ARCHIVE_TOKEN GH_TOKEN GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0
CC_EXPECT_SHELL=yes node scripts/check-bank-layout.cjs
node scripts/retire-public-working-tree.cjs
# Create only a local candidate; never change public refs.
candidate="$(printf '%s\n' 'CompChemie clean public source baseline' | git -c user.name='CompChemie rehearsal' -c user.email='rehearsal@users.noreply.github.com' commit-tree HEAD^{tree})"
test "$(git rev-list --count "$candidate")" = 1
test "$(git rev-parse "$candidate^{tree}")" = "$(git rev-parse HEAD^{tree})"
mkdir "$tmp/candidate"
git archive "$candidate" | tar -x -C "$tmp/candidate"
(
 cd "$tmp/candidate"
 CC_EXPECT_SHELL=yes node scripts/check-bank-layout.cjs
 CC_BANK_LAYOUT=shell node tests/pwa-check.cjs
 node tests/release-check.cjs
 node tests/private-reader.cjs
 node tests/mandatory-private-source.cjs
 node tests/bank-bootstrap-source.cjs
 node scripts/build-public-shell.cjs
)
git ls-remote --refs origin 'refs/heads/*' 'refs/tags/*' 'refs/pull/*' | sort -k2 > "$tmp/public-refs-end"
cmp "$tmp/public-refs" "$tmp/public-refs-end"
echo 'Parentless candidate tested locally; public refs unchanged.'
