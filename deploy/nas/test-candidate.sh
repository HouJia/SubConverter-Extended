#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp)
sed -E 's|^managed_config_prefix .*|managed_config_prefix = "https://example.org/sub?"|;s|^password .*|password = "fixture-only"|' deploy/nas/pref.toml > "$tmp"
inventory=$(mktemp)
python3 - "$inventory" <<'PYTHON'
import json,sys
d={}
for l in open('deploy/nas/config-template.ini'):
 if l.startswith('custom_proxy_group='):
  name,_,pattern,*rest=l.strip().split('=',1)[1].split(chr(96))
  if name.startswith('地区 · ') and '美国节点' not in name or '原生 ISP' in name:d[name]=pattern
assert len(d)==6
json.dump({'https://example.org/known':d},open(sys.argv[1],'w'),ensure_ascii=False)
PYTHON
chmod 644 "$inventory"
id=$(docker run -v "$inventory:/run/subconverter/inventory.json:ro" --platform linux/amd64 -d -p 127.0.0.1::25500 -v "$tmp:/base/pref.toml:ro" "${IMAGE:?}")
trap 'unlink "$inventory"; unlink "$tmp"; docker rm -f "$id" >/dev/null' EXIT
port=$(docker port "$id" 25500/tcp | head -1)
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "http://$port/version" >/dev/null
python3 deploy/nas/test-conversion.py "$port"
