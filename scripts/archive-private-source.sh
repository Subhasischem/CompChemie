#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${ARCHIVE_TOKEN:?Missing private archive credential}"
target=Subhasischem/CompChemie-Private-Archive
export GH_TOKEN="$ARCHIVE_TOKEN"
test "$(gh api "repos/$target" --jq '.private')" = true
test "$(gh api "repos/$target" --jq '.full_name')" = "$target"
# No credential embedded in URLs or printed. Git credential helper only for this process.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.helper
export GIT_CONFIG_VALUE_0='!f() { if [ "$1" = get ]; then printf "username=x-access-token\npassword=%s\n" "$ARCHIVE_TOKEN"; fi; }; f'
export GIT_TERMINAL_PROMPT=0
remote="https://github.com/$target.git"
git fsck --full
# Archive the checked-out main history without force; no deletion of remote refs.
git push "$remote" HEAD:refs/heads/main
# Preserve every branch fetched from the source, not only main.
while read -r sha ref; do
  name="${ref#refs/remotes/origin/}"
  if [ "$name" = HEAD ] || [ "$name" = main ]; then continue; fi
  git push "$remote" "$sha:refs/heads/$name"
done < <(git for-each-ref --format='%(objectname) %(refname)' refs/remotes/origin)
# Preserve source release tags as well; do not overwrite divergent tags.
git push "$remote" --tags
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
git clone --mirror "$remote" "$dir/restore.git"
git -C "$dir/restore.git" fsck --full
test "$(git rev-parse HEAD)" = "$(git -C "$dir/restore.git" rev-parse refs/heads/main)"
while read -r sha ref; do
  test "$sha" = "$(git -C "$dir/restore.git" rev-parse "$ref")"
done < <(git for-each-ref --format='%(objectname) %(refname)' refs/tags)
while read -r sha ref; do
  name="${ref#refs/remotes/origin/}"
  if [ "$name" = HEAD ] || [ "$name" = main ]; then continue; fi
  test "$sha" = "$(git -C "$dir/restore.git" rev-parse "refs/heads/$name")"
  echo "Verified historical branch $name $sha"
done < <(git for-each-ref --format='%(objectname) %(refname)' refs/remotes/origin)
echo "Private archive main, historical branches and tags restored and verified at $(git rev-parse HEAD)"
# Preserve released binary bytes in a separate private branch; never move public release tags.
bash scripts/archive-release-assets.sh "$remote"
echo 'Database records and signing secrets require separate backup.'
