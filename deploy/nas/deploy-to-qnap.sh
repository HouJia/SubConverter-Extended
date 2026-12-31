#!/usr/bin/env bash
# 仅传送候选镜像，现有容器由管理员在验收后显式切换。
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${NAS_HOST:?请指定 SSH 主机}" "${DOCKER_REMOTE:?请指定远端 Docker 路径}"
[[ "$DOCKER_REMOTE" =~ ^/[a-zA-Z0-9_./-]+$ ]] || exit 2
export IMAGE="${IMAGE:-subconverter:candidate}"
bash deploy/nas/build-candidate.sh
docker save "$IMAGE" | ssh -o BatchMode=yes "$NAS_HOST" "$DOCKER_REMOTE load"
echo "已导入候选镜像，未重启现有服务。请只读挂载私有 /base/pref.toml 后复验。"
