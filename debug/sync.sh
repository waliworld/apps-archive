#!/bin/sh
# Brings the DEBUG build up to date with public Beem-Net:
#   sh debug/sync.sh            from Beem-Net's main
#   sh debug/sync.sh <commit>   from any Beem-Net commit (full or short hash), e.g. a release
# Needs git and node. Run it from anywhere; it works in a temporary folder and pushes to
# waliworld/apps-archive, branch beem-net-debug, as a normal commit (nothing is overwritten or force-pushed).
set -e
FROM="${1:-main}"
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
git clone -q -b beem-net-debug https://github.com/waliworld/apps-archive "$W/debug"
git clone -q https://github.com/waliworld/Beem-Net "$W/net"
git -C "$W/net" checkout -q "$FROM"
SHA=$(git -C "$W/net" rev-parse --short HEAD)
VER=$(node -e 'console.log(require(process.argv[1]).version)' "$W/net/apps/mgu_browser/app.json")
cp -a "$W/debug/debug" "$W/keep-debug"; cp "$W/debug/DEBUG-BRANCH.md" "$W/keep-readme"
cd "$W/debug"
git rm -rq --ignore-unmatch . && find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
(cd "$W/net" && tar cf - --exclude=./.git .) | tar xf -
cp -a "$W/keep-debug" debug; cp "$W/keep-readme" DEBUG-BRANCH.md
node debug/patch.js
node --check apps/mgu_browser/chromium_frontend.js
git add -A
if git diff --cached --quiet; then echo "Already up to date with Beem-Net $SHA ($VER)"; exit 0; fi
git -c user.name="${GIT_AUTHOR_NAME:-$(git config user.name || echo debug-sync)}" -c user.email="${GIT_AUTHOR_EMAIL:-$(git config user.email || echo debug-sync@localhost)}" \
  commit -q -m "Beem-Net DEBUG from Beem-Net $SHA ($VER): park lock off, named DEBUG, no release workflow"
git push -q origin HEAD:beem-net-debug
echo "DEBUG build updated to Beem-Net $SHA ($VER). In the Store: refresh the apps-archive source and update Beem-Net DEBUG."
