#!/usr/bin/env bash
# 按锁构建候选。凭据只在启动时通过外部 pref.toml 挂载。
set -euo pipefail
cd "$(dirname "$0")/../.."
lock=$(mktemp)
trap 'rm -f "$lock"' EXIT
python3 scripts/ci/dependency_snapshot.py emit --github-env "$lock"
args=()
while IFS= read -r value; do args+=(--build-arg "$value"); done < "$lock"
tag=${IMAGE:-subconverter:candidate}
docker build --platform linux/amd64 --build-arg NAS_PROFILES=1 "${args[@]}" --build-arg SHA="${BUILD_SHA:-$(git rev-parse --short HEAD)}" --build-arg THREADS="${THREADS:-3}" -t "$tag-base" .
docker build --platform linux/amd64 -f deploy/nas/Dockerfile --build-arg BASE_IMAGE="$tag-base" -t "$tag" .
