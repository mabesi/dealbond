#!/usr/bin/env bash
# Builds DealBond with adapter-node and assembles a self-contained deploy
# bundle: build output, the Caatinga contract artifacts and production
# dependencies. Publication (DNS, VPS, Caddy, server env) is done by the
# owners, not by this script.
set -euo pipefail

cd "$(dirname "$0")/.."
OUT="${1:-../../dealbond-deploy}"

echo "[dealbond] installing dependencies"
pnpm install --frozen-lockfile

echo "[dealbond] building with adapter-node"
pnpm build

echo "[dealbond] assembling deploy bundle in $OUT"
rm -rf "$OUT"
mkdir -p "$OUT"
cp -r build "$OUT/"
cp caatinga.artifacts.json package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc "$OUT/"

(
    cd "$OUT"
    pnpm install --prod --frozen-lockfile --ignore-scripts
)

echo "[dealbond] done: $OUT"
echo "[dealbond] run with: node build (needs the runtime env vars from docs/public-demo-deployment.md)"
