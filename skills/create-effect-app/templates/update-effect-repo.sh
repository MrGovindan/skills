#!/usr/bin/env sh
# Moves the vendored Effect source (repos/effect, a squashed git subtree) to the
# tag matching an effect version. Run it in the same change that bumps `effect`.
#   sh scripts/update-effect-repo.sh            # version of the installed effect
#   sh scripts/update-effect-repo.sh 4.3.0
set -eu
url=https://github.com/Effect-TS/effect.git
prefix=repos/effect

version="${1:-$(node -p 'require("effect/package.json").version' 2>/dev/null || true)}"
if [ -z "$version" ]; then
  for p in packages/*/node_modules/effect/package.json node_modules/effect/package.json; do
    [ -f "$p" ] && version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$p" | head -n1) && break
  done
fi
[ -n "$version" ] || { echo "usage: $0 <effect version>" >&2; exit 1; }
tag="effect@$version"

if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes first: git subtree needs a clean tree." >&2
  exit 1
fi

if [ ! -d "$prefix" ]; then
  git fetch --depth 1 --no-tags "$url" "refs/tags/$tag"
  git subtree add --prefix "$prefix" FETCH_HEAD --squash -m "chore: vendor $tag into $prefix"
  exit 0
fi

# A squash merge diffs from the previous upstream commit, so fetch it too (shallow).
previous=$(git log -1 --grep="git-subtree-dir: $prefix" --format=%B | sed -n 's/^git-subtree-split: //p' | head -n1)
[ -n "$previous" ] && git fetch --depth 1 --no-tags "$url" "$previous"
git fetch --depth 1 --no-tags "$url" "refs/tags/$tag"
git subtree merge --prefix "$prefix" FETCH_HEAD --squash -m "chore: update $prefix to $tag"
