#!/usr/bin/env bash
set -euo pipefail
umask 077
dest="${1:?Specify a new directory on a trusted private disk outside the checkout}"
mkdir -m 700 "$dest"
git fsck --full
git bundle create "$dest/CompChemie.bundle" --all
git bundle verify "$dest/CompChemie.bundle"
git clone --mirror "$dest/CompChemie.bundle" "$dest/restore-check.git"
git -C "$dest/restore-check.git" fsck --full
test "$(git rev-parse refs/heads/main)" = "$(git -C "$dest/restore-check.git" rev-parse refs/heads/main)"
(cd "$dest" && sha256sum CompChemie.bundle > SHA256SUMS.txt && sha256sum -c SHA256SUMS.txt)
echo 'Git backup and restore verified. Store privately; excludes Actions secrets, releases and Supabase records.'