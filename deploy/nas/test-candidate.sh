#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp)
sed -E 's|^managed_config_prefix .*|managed_config_prefix = "https://example.org/sub?"|;s|^password .*|password = "fixture-only"|' deploy/nas/pref.toml > "$tmp"
id=$(docker run --platform linux/amd64 -d -p 127.0.0.1::25500 -v "$tmp:/base/pref.toml:ro" "${IMAGE:?}")
trap 'unlink "$tmp"; docker rm -f "$id" >/dev/null' EXIT
port=$(docker port "$id" 25500/tcp | head -1)
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "http://$port/version" >/dev/null
python3 deploy/nas/test-conversion.py "$port"
