#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../scripts/history-atomic-plan.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
git init -q --bare "$tmp/remote.git"
git init -q -b main "$tmp/local"
cd "$tmp/local"
git config user.name Test; git config user.email test@example.invalid
echo old > content; git add content; git commit -qm old
old="$(git rev-parse HEAD)"
for b in deploy-ncert-v092 deploy-organic-v091 deploy-physical-v093 deploy-pyq-v085 fix-question-display-v094 phase10-premium-v100; do git branch "$b"; done
git tag android-v1.7.8
git remote add origin "$tmp/remote.git"
git push -q --all origin; git push -q --tags origin
git -C "$tmp/remote.git" symbolic-ref HEAD refs/heads/main
git -C "$tmp/remote.git" config receive.denyDeleteCurrent true
git ls-remote --refs origin | sort -k2 > "$tmp/before"
echo clean > content; git add content
candidate="$(echo clean | git commit-tree "$(git write-tree)")"
cc_atomic_plan "$tmp/before" "$candidate"
cc_atomic_dry_run origin
git ls-remote --refs origin | sort -k2 > "$tmp/after"; cmp "$tmp/before" "$tmp/after"
# Simulate a concurrent change to one branch, require entire atomic push to fail.
git commit -qm concurrent
git push -q origin HEAD:refs/heads/deploy-ncert-v092
git ls-remote --refs origin | sort -k2 > "$tmp/concurrent"
if git push --atomic "${CC_LEASES[@]}" origin "${CC_REFSPECS[@]}"; then echo 'Unexpected stale lease success'; exit 1; fi
git ls-remote --refs origin | sort -k2 > "$tmp/after"; cmp "$tmp/concurrent" "$tmp/after"
# Execute only against disposable local remote to validate actual atomic behavior.
cc_atomic_plan "$tmp/concurrent" "$candidate"
git push --atomic "${CC_LEASES[@]}" origin "${CC_REFSPECS[@]}"
git ls-remote --refs origin | sort -k2 > "$tmp/after"
printf '%s\trefs/heads/main\n%s\trefs/tags/android-v1.7.8\n' "$candidate" "$candidate" > "$tmp/clean"
cmp "$tmp/clean" "$tmp/after"
test "$(git rev-list --count "$candidate")" = 1
printf '%s\trefs/heads/unexpected\n' "$old" >> "$tmp/before"
if cc_atomic_plan "$tmp/before" "$candidate"; then echo 'Unexpected ref accepted'; exit 1; fi
echo 'Atomic fixture passed: dry-run unchanged, stale lease all-or-none, successful local cutover, unexpected ref rejected.'
