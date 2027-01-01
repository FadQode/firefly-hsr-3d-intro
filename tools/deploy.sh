#!/usr/bin/env bash
# Publishes the last commit to GitHub Pages:  bun run deploy
# It builds from a clean copy of the commit, so files git ignores (the character models) never go online.
set -euo pipefail
cd "$(dirname "$0")/.."
remote=$(git remote get-url origin)
name=$(git config user.name)
email=$(git config user.email)
rev=$(git rev-parse --short HEAD)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git archive HEAD | tar -x -C "$work"
cd "$work"
bun install --frozen-lockfile
bun run build
if find dist -iregex '.*\.\(glb\|gltf\|fbx\|vrm\|pmx\)' | grep -q .; then echo 'Stopped: a model file is in the build.'; exit 1; fi

cd dist
touch .nojekyll
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Deploy $rev"
# This branch only ever holds the newest build, so replacing it is safe.
git push -f "$remote" gh-pages
