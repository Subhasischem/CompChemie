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
# Fetch only advertised refs; never push or change remote refs.
git fetch --no-tags origin '+refs/heads/*:refs/audit/heads/*' '+refs/tags/*:refs/audit/tags/*'
if grep -q 'refs/pull/' "$tmp/before"; then
  git fetch --no-tags origin '+refs/pull/*:refs/audit/pull/*'
fi
node scripts/post-cutover-refs.cjs "$tmp/before" "$root" "$(git rev-parse HEAD)" "7e64df3e3f7a4665a1c999b8c54d7eb217c0fb32"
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
snapshot > "$tmp/after"
cmp "$tmp/before" "$tmp/after"
echo 'PUBLIC VERIFICATION PASSED: clean reachable history and four original release downloads.'
