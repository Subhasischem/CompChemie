#!/usr/bin/env bash
set -euo pipefail
umask 077
source scripts/history-atomic-plan.sh
test "$(git remote get-url origin)" = https://github.com/Subhasischem/CompChemie
test -z "$(git status --porcelain)"
: "${PUBLIC_TOKEN:?Missing GitHub workflow token}"
: "${ARCHIVE_TOKEN:?Missing archive token}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
snapshot() { git ls-remote --refs origin 'refs/heads/*' 'refs/tags/*' 'refs/pull/*' | sort -k2; }
snapshot > "$tmp/refs"
cat > "$tmp/expected" <<'REFS'
768e723548c0f3e8cb50063aaad12ac503f48b36 refs/heads/deploy-ncert-v092
79144834903b32b6aac745034d136dfaefd26c6f refs/heads/deploy-organic-v091
40244be9da3566ee87b1299ca32dfc06ef752148 refs/heads/deploy-physical-v093
3322e30683df7190dd034d3a5c08527f04ecf349 refs/heads/deploy-pyq-v085
03e5a49c713f249fe644a7f04fe7e606a87f58a9 refs/heads/fix-question-display-v094
ef1220662f0afba099cbf0098f8735b62724ba93 refs/heads/phase10-premium-v100
caa5dd24201a34c28c37c9c9d8c12d1dbb6eb10d refs/tags/android-v1.7.8
REFS
printf '%s refs/heads/main\n' "$(git rev-parse HEAD)" >> "$tmp/expected"
sort -k2 "$tmp/expected" | awk '{print $1,$2}' > "$tmp/expected.sorted"
awk '{print $1,$2}' "$tmp/refs" > "$tmp/actual"
cmp "$tmp/expected.sorted" "$tmp/actual"
# Recheck archive at this exact HEAD and validate candidate content.
bash scripts/history-retirement-rehearsal.sh rehearsal
export GH_TOKEN="$PUBLIC_TOKEN"
repo=Subhasischem/CompChemie
release_snapshot() {
 gh api "repos/$repo/releases/470551739" | node scripts/history-release-verify.cjs
}
release_snapshot > "$tmp/release-before"
candidate="$(printf '%s\n' 'CompChemie clean public source baseline' | GIT_AUTHOR_DATE=2026-12-08T00:00:00Z GIT_COMMITTER_DATE=2026-12-08T00:00:00Z git -c user.name='CompChemie retirement' -c user.email='retirement@users.noreply.github.com' commit-tree HEAD^{tree})"
test "$(git rev-list --count "$candidate")" = 1
test "$(git rev-parse "$candidate^{tree}")" = "$(git rev-parse HEAD^{tree})"
cc_atomic_plan "$tmp/refs" "$candidate"
# Authenticate only the public dry run, never use the archive PAT for it.
gh auth setup-git
snapshot > "$tmp/prepush"
cmp "$tmp/refs" "$tmp/prepush"
cc_atomic_dry_run origin
snapshot > "$tmp/after"
cmp "$tmp/refs" "$tmp/after"
release_snapshot > "$tmp/release-after"
cmp "$tmp/release-before" "$tmp/release-after"
echo "Candidate $candidate tree $(git rev-parse "$candidate^{tree}")"
echo 'ATOMIC DRY RUN PASSED; public refs and release metadata unchanged.'
echo 'Real cutover intentionally disabled pending owner review; no fallback to non-atomic push.'
