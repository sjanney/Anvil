#!/usr/bin/env bash
# Decides what a run of release-desktop.yml does. Prints lines for GITHUB_OUTPUT.
# Input: EVENT, REF, VERSION, CURRENT (package.json), RELEASES (one tag a line).
set -euo pipefail

fail() { echo "::error::$1" >&2; exit 1; }

if [[ "$EVENT" == push ]]; then
  tag="${REF#refs/tags/}"
  # Publishing a draft creates its tag, and that release is already built.
  if grep -qxF -- "$tag" <<<"$RELEASES"; then echo "build=false"; exit 0; fi
  printf 'build=true\ntag=%s\n' "$tag"
  exit 0
fi

if [[ -z "$VERSION" ]]; then echo "build=true"; exit 0; fi

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "The version must look like 2.0.22"
[[ "$REF" == refs/heads/main ]] || fail "Release from main. Leave the version empty for a test build"
tag="desktop-v$VERSION"
grep -qxF -- "$tag" <<<"$RELEASES" && fail "$tag exists. Delete that draft first, or use a higher version"
highest=$(printf '%s\n%s\n' "$CURRENT" "$(sed -n 's/^desktop-v//p' <<<"$RELEASES")" | sed '/^$/d' | sort -V | tail -1)
[[ "$(printf '%s\n%s\n' "$highest" "$VERSION" | sort -V | tail -1)" == "$VERSION" ]] || fail "The version must be $highest or higher"
printf 'build=true\ntag=%s\nversion=%s\n' "$tag" "$VERSION"
