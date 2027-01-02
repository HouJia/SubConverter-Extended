#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp)
sed -E 's|^managed_config_prefix .*|managed_config_prefix = "https://example.org/sub?"|;s|^password .*|password = "fixture-only"|' deploy/nas/pref.toml > "$tmp"
inventory=$(mktemp)
python3 - "$inventory" <<'PYTHON'
import json,sys
known={'regions':[{'name':'地区 · 美国节点','filter':'^(?:美国一|美国二)$'}],
       'preferred':'地区 · 美国节点','members':['美国一','美国二']}
json.dump({'https://example.org/known':known},open(sys.argv[1],'w'),ensure_ascii=False)
PYTHON
chmod 644 "$inventory"
id=$(docker run -v "$inventory:/run/subconverter/inventory.json:ro" --platform linux/amd64 -d -p 127.0.0.1::25500 -v "$tmp:/base/pref.toml:ro" "${IMAGE:?}")
trap 'unlink "$inventory"; unlink "$tmp"; docker rm -f "$id" >/dev/null' EXIT
port=$(docker port "$id" 25500/tcp | head -1)
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "http://$port/version" >/dev/null
plain=$(curl -fsS -H 'Accept: text/plain, */*' "http://$port/version")
test "$plain" = "$(curl -fsS "http://$port/version.txt")"
test "$plain" = "$(curl -fsS -H 'Accept: text/plain, */*' -H 'Sec-Fetch-Mode: cors' -H 'Sec-Fetch-Dest: empty' -H 'Origin: https://openclash.local' "http://$port/version")"
curl -fsS -H 'Accept: text/html' "http://$port/version" > "$tmp.html"
grep -qi '<!doctype html>' "$tmp.html"
unlink "$tmp.html"
python3 deploy/nas/test-conversion.py "$port"
