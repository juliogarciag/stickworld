#!/usr/bin/env bash
# Runs every verification in this folder and writes proof into ./proof.
# Usage: bash verifications/61-put-held-item-away-while-carrying/run.sh   (from anywhere)
set -u
cd "$(dirname "$0")"
repo="$(cd ../.. && pwd -P)"
if [ ! -d node_modules ]; then
  pnpm install --ignore-workspace --frozen-lockfile
  npx playwright install chromium
fi
mkdir -p proof

# The "before" script plays the game as main has it: a checkout of the commit this branch was cut
# from, in a folder of its own that is taken away again when the run ends.
before="$(mktemp -d)/stickworld-before-61"
base="$(git -C "$repo" merge-base HEAD origin/main)"
git -C "$repo" worktree add --detach "$before" "$base" >/dev/null 2>&1
(cd "$before" && pnpm install --frozen-lockfile >/dev/null 2>&1)
trap 'git -C "$repo" worktree remove --force "$before" >/dev/null 2>&1' EXIT
export BEFORE_ROOT="$before"

status=0
for script in 01-before-on-main 02-put-away-while-carrying; do
  echo
  echo "=== $script ==="
  # Console output is proof too: keep machine paths out of it, like writeProof does.
  node "$script.mjs" 2>&1 | sed "s#$repo#<repo>#g" | tee "proof/$script.txt"
  if [ "${PIPESTATUS[0]}" -ne 0 ]; then status=1; fi
done
echo
if [ $status -eq 0 ]; then echo "ALL VERIFICATIONS PASSED"; else echo "SOME VERIFICATIONS FAILED"; fi
exit $status
