#!/usr/bin/env bash
set -euo pipefail
umask 077
remote="${1:?Private archive remote required}"
test "$remote" = https://github.com/Subhasischem/CompChemie-Private-Archive.git
test "$(gh api repos/Subhasischem/CompChemie-Private-Archive --jq '.private')" = true
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone --no-checkout "$remote" "$tmp/archive"
cd "$tmp/archive"
if git show-ref --verify --quiet refs/remotes/origin/release-binary-backup; then
 git checkout -b release-binary-backup origin/release-binary-backup
else
 git checkout --orphan release-binary-backup
 git rm -rf --ignore-unmatch . >/dev/null
fi
git config user.name 'CompChemie archive workflow'
git config user.email 'archive@users.noreply.github.com'
mkdir -p android-v1.7.8
base=https://github.com/Subhasischem/CompChemie/releases/download/android-v1.7.8
while read -r sha name; do
 curl --fail --silent --show-error --location --retry 3 "$base/$name" -o "android-v1.7.8/$name"
 printf '%s  %s\n' "$sha" "android-v1.7.8/$name" | sha256sum -c -
done <<'CHECKSUMS'
fdba1538cfc488655f04ee785274966ceaa88b2fc3787f361bf5047192931a9d apk-info.txt
fe8fa0f152f1890280613014b2363e57c622c19f099688506395177d385f2ce1 CompChemie-Studio-1.7.8-release.apk
8856c132be97a7ad82e8506e7b5656ebc610c4e3b790e696778298426252cf30 SHA256SUMS.txt
3f3dd31ea3f42b7eef9552df7a0e359553070d04b9685094e100fa8630db0082 signature.txt
CHECKSUMS
(cd android-v1.7.8 && sha256sum -c SHA256SUMS.txt)
grep -qi '6a86cfa68e7c45cbb046f09b2e65c5d8721cdaeeab0303499a4240cba2468d8a' android-v1.7.8/signature.txt
git add android-v1.7.8
if ! git diff --cached --quiet; then git commit -m 'Preserve verified signed Android 1.7.8 release assets'; fi
git push "$remote" HEAD:refs/heads/release-binary-backup
git clone --single-branch --branch release-binary-backup "$remote" "$tmp/restore"
for f in android-v1.7.8/*; do cmp "$f" "$tmp/restore/$f"; done
echo 'All four release assets restored byte-for-byte; published checksum and recorded signing fingerprint matched.'
