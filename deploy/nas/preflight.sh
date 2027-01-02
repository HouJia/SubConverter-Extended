#!/usr/bin/env bash
# Run from a clean worktree with Node 24, PyYAML, and a Docker engine.
set -euo pipefail
cd "$(dirname "$0")/../.."
export IMAGE=${IMAGE:-subconverter:preflight-$(git rev-parse --short HEAD)}
export BUILD_SHA=${BUILD_SHA:-$(git rev-parse HEAD)}
node --test deploy/nas/profiles/*.test.mjs
bash deploy/nas/test-gateway.sh
bash deploy/nas/build-candidate.sh
bash deploy/nas/test-candidate.sh
echo "NAS preflight passed: $BUILD_SHA"
