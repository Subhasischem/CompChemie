#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${GH_TOKEN:?Missing sandbox-only token}"
repo=Subhasischem/CompChemie-Release-Sandbox
test "$(gh api "repos/$repo" --jq '.full_name')" = "$repo"
test "$(gh api "repos/$repo" --jq '.private')" = true
test "$(gh api "repos/$repo" --jq '.fork')" = false
test "$(gh api "repos/$repo/actions/permissions" --jq '.enabled')" = false
# Only synthetic data; no checkout or archive content pushed.
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q -b main
git config user.name 'CompChemie sandbox'
git config user.email 'sandbox@users.noreply.github.com'
gh auth setup-git
git remote add origin "https://github.com/$repo.git"
# Allow repeated tests without deleting previous evidence. Unique branch/tag per run.
suffix="${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
branch="test-$suffix"; tag="dummy-$suffix"
git switch -qc "$branch"
printf 'synthetic old content\n' > dummy.txt
git add dummy.txt; git commit -qm 'Synthetic old baseline'
old="$(git rev-parse HEAD)"
git tag "$tag"
git push --atomic origin "HEAD:refs/heads/$branch" "refs/tags/$tag"
printf 'CompChemie dummy release asset; no production data\n' > "$tmp/dummy-asset.txt"
gh release create "$tag" "$tmp/dummy-asset.txt" --repo "$repo" --verify-tag --title "Dummy $suffix" --notes 'Synthetic tag reassignment test only'
gh api "repos/$repo/releases/tags/$tag" > before.json
jq -e '.immutable == false and .draft == false and (.assets|length)==1' before.json >/dev/null
id="$(jq -r .id before.json)"
asset="$(jq -r '.assets[0].id' before.json)"
hash="$(sha256sum dummy-asset.txt | cut -d' ' -f1)"
# Create clean root using only a synthetic tree.
printf 'synthetic clean content\n' > dummy.txt
git add dummy.txt
candidate="$(echo 'Synthetic clean root' | git commit-tree "$(git write-tree)")"
test "$(git rev-list --count "$candidate")" = 1
git push --atomic "--force-with-lease=refs/heads/$branch:$old" "--force-with-lease=refs/tags/$tag:$old" origin "$candidate:refs/heads/$branch" "$candidate:refs/tags/$tag"
test "$(git ls-remote origin "refs/tags/$tag" | cut -f1)" = "$candidate"
test "$(git ls-remote origin "refs/heads/$branch" | cut -f1)" = "$candidate"
gh api "repos/$repo/releases/tags/$tag" > after.json
jq -e --argjson id "$id" --argjson asset "$asset" '.id==$id and (.assets|length)==1 and .assets[0].id==$asset' after.json >/dev/null
mkdir downloaded
gh release download "$tag" --repo "$repo" --pattern dummy-asset.txt --dir downloaded
test "$(sha256sum downloaded/dummy-asset.txt | cut -d' ' -f1)" = "$hash"
echo "SANDBOX PASSED: release $id asset $asset preserved after atomic tag reassignment; downloaded bytes matched."
echo "Synthetic test retained in private sandbox for inspection."
