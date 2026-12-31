#!/usr/bin/env bash
# 仅传输受版本控制的源码，在远端独立目录构建。
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${NAS_HOST:?请指定 SSH 主机}" "${DOCKER_REMOTE:?请指定远端 Docker 路径}"
[[ "$DOCKER_REMOTE" =~ ^/[a-zA-Z0-9_./-]+$ ]] || exit 2
sha=$(git rev-parse --short HEAD)
git archive HEAD | ssh -o BatchMode=yes "$NAS_HOST" "set -eu; export BUILD_SHA=$sha PATH=$(dirname "$DOCKER_REMOTE"):\$PATH; d=\$(mktemp -d); cd \"\$d\"; tar xf -; bash deploy/nas/build-candidate.sh"
