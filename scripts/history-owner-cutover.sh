#!/usr/bin/env bash
set -euo pipefail
umask 077
source scripts/history-atomic-plan.sh
test "$(git remote get-url origin)" = https://github.com/Subhasischem/CompChemie
test -z "$(git status --porcelain)"
mode="${1:-dry-run}"
[[ "$mode" = dry-run || "$mode" = execute ]]
if [[ "$mode" = execute ]]; then
  test "${OWNER_CONFIRM:-}" = "RETIRE PUBLIC HISTORY AND MOVE RELEASE TAG"
  test "${EXPECTED_MAIN:-}" = "$(git rev-parse HEAD)"
  test "${BACKUPS_CONFIRMED:-}" = true
  test "${SANDBOX_CONFIRMED:-}" = true
  test "${WRITES_FROZEN:-}" = true
fi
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
if [[ "$mode" = dry-run ]]; then exit 0; fi
test "${EXPECTED_CANDIDATE:-}" = "$candidate"
# Require a successful sandbox test run on this exact implementation commit.
[[ "${SANDBOX_RUN_ID:-}" =~ ^[0-9]+$ ]]
gh api "repos/$repo/actions/runs/$SANDBOX_RUN_ID" | jq -e --arg sha "$(git rev-parse HEAD)" '.head_sha == $sha and .conclusion == "success" and .event == "workflow_dispatch" and .path == ".github/workflows/history-release-sandbox.yml"' >/dev/null
gh api "repos/$repo/actions/runs/$SANDBOX_RUN_ID/jobs" | jq -e 'any(.jobs[]; .name == "sandbox" and .conclusion == "success" and any(.steps[]; .name == "Test dummy release tag reassignment" and .conclusion == "success"))' >/dev/null
# Verify exact current QA on the source commit. Manual workflows after cutover are still required.
for workflow in quality.yml browser-qa.yml sharing-db-qa.yml; do
 gh api "repos/$repo/actions/workflows/$workflow/runs?head_sha=$(git rev-parse HEAD)&status=completed&per_page=20" | jq -e 'any(.workflow_runs[]; .conclusion == "success")' >/dev/null
done
# No separate ref updates, no fallback, and no automatic rollback to exposed history.
snapshot > "$tmp/final-before"
cmp "$tmp/refs" "$tmp/final-before"
release_snapshot > "$tmp/release-final-before"
cmp "$tmp/release-before" "$tmp/release-final-before"
git -c push.followTags=false push --atomic --porcelain "${CC_LEASES[@]}" origin "${CC_REFSPECS[@]}"
echo 'ATOMIC PUSH RETURNED SUCCESS; verification follows.'
printf '%s\trefs/heads/main\n%s\trefs/tags/android-v1.7.8\n' "$candidate" "$candidate" > "$tmp/expected-after"
snapshot > "$tmp/actual-after"
cmp "$tmp/expected-after" "$tmp/actual-after"
# Release target_commitish is metadata, not the actual tag; allow it to differ but require identity and assets.
release_snapshot > "$tmp/release-final-after"
diff <(jq -S 'del(.target)' "$tmp/release-before") <(jq -S 'del(.target)' "$tmp/release-final-after")
# Verify actual bytes from existing release URLs, not just metadata.
gh api "repos/$repo/releases/470551739" > "$tmp/release.json"
while IFS=
\t' read -r name digest url; do
 curl --fail --silent --show-error --location --retry 3 "$url" -o "$tmp/$name"
 test "$(sha256sum "$tmp/$name" | cut -d' ' -f1)" = "${digest#sha256:}"
done < <(jq -r '.assets[] | [.name,.digest,.browser_download_url] | @tsv' "$tmp/release.json")
echo "CUTOVER VERIFIED: $candidate; release ID and four asset bytes preserved."
echo 'Run public shell deployment and full QA manually. Do not restore exposed refs.'

