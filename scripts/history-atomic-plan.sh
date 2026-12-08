#!/usr/bin/env bash
# Source only. No network or mutation on load.
cc_atomic_plan() {
  local snapshot="$1" candidate="$2" sha ref
  CC_LEASES=() CC_REFSPECS=()
  while read -r sha ref; do
    [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || return 1
    case "$ref" in
      refs/heads/main|refs/tags/android-v1.7.8) CC_REFSPECS+=("$candidate:$ref");;
      refs/heads/deploy-ncert-v092|refs/heads/deploy-organic-v091|refs/heads/deploy-physical-v093|refs/heads/deploy-pyq-v085|refs/heads/fix-question-display-v094|refs/heads/phase10-premium-v100) CC_REFSPECS+=(":$ref");;
      *) echo "Unexpected ref; stop: $ref" >&2; return 1;;
    esac
    CC_LEASES+=("--force-with-lease=$ref:$sha")
  done < "$snapshot"
  [[ ${#CC_LEASES[@]} = 8 ]] || return 1
  [[ "$(awk '{print $2}' "$snapshot" | sort -u | wc -l)" -eq 8 ]] || return 1
}
cc_atomic_dry_run() {
  git -c push.followTags=false push --atomic --dry-run --porcelain "${CC_LEASES[@]}" "$1" "${CC_REFSPECS[@]}"
}
