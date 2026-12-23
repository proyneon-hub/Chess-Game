#!/bin/bash
set -euo pipefail
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
git archive 26333ce4caef3b09805d529a3eefc36b4e0d8a5e lib tsconfig.json | tar -x -C "$base"
echo 'export * from "./lib/game"; export * from "./lib/battle/search"' > "$base/index.ts"
node_modules/.bin/esbuild "$base/index.ts" --bundle --platform=node --outfile="$base/old.cjs"
OLD="$base/old.cjs" node_modules/.bin/tsx scripts/study.ts "$@"
