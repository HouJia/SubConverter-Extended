#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
id=''
cleanup() {
  if [[ -n "$id" ]]; then docker rm -f "$id" >/dev/null; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
tmp="$work/pref.toml"
sed -E 's|^managed_config_prefix .*|managed_config_prefix = "https://example.org/sub?"|;s|^password .*|password = "fixture-only"|' deploy/nas/pref.toml > "$tmp"
inventory="$work/inventory.json"
python3 - "$inventory" <<'PYTHON'
import json,sys
known={'regions':[{'name':'地区 · 美国节点','filter':'^(?:美国一|美国二)$'}],
       'preferred':'地区 · 美国节点','members':['美国一','美国二']}
json.dump({'https://example.org/known':known},open(sys.argv[1],'w'),ensure_ascii=False)
PYTHON
chmod 644 "$inventory"
# Use the same service identity as the NAS, with synthetic data only.
mkdir -p "$work/private"
cp "$inventory" "$work/private/inventory.json"
printf 'test-only' | python3 -c 'import sys,hashlib;print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())' >"$work/private/editor.sha256"
# Generate a minimal GeoSite fixture from the same rule categories as the image.
python3 - "$work/private/geosite.dat" <<'PYTHON'
import re,sys
from pathlib import Path
def field(tag, blob):
    assert len(blob) < 128
    return bytes([tag, len(blob)]) + blob
template = Path('deploy/nas/config-template.ini').read_text()
keys = sorted(set(re.findall(r'GEOSITE,([^,\s]+)', template, re.I)))
assert keys
data = b''.join(field(10, field(10, key.upper().encode()) +
                field(18, b'\x08\x02'+field(18, b'fixture.example.org'))) for key in keys)
Path(sys.argv[1]).write_bytes(data)
PYTHON
chmod 755 "$work/private"
chmod 644 "$work/private/"*
id=$(docker run --platform linux/amd64 -d -p 127.0.0.1::25500 -p 127.0.0.1::18531 \
  -v "$work/private:/run/subconverter:ro" \
  --tmpfs /var/lib/subconverter/profiles:uid=101,gid=101,mode=0700 -v "$tmp:/base/pref.toml:ro" "${IMAGE:?}")
port=$(docker port "$id" 25500/tcp | head -1)
profiles=$(docker port "$id" 18531/tcp | head -1)
# Wait for both listeners before testing behavior. Failed assertions never retry.
for address in "$port/healthz" "$profiles/subapi/profiles/v1/"; do
  ready=0
  for attempt in {1..30}; do
    if [[ $(docker inspect -f '{{.State.Running}}' "$id") != true ]]; then break; fi
    status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 2 "http://$address" 2>/dev/null || true)
    if [[ "$address" == "$port/healthz" && "$status" == 200 || "$address" != "$port/healthz" && "$status" == 403 ]]; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" != 1 ]]; then
    echo "Startup failed: $address" >&2
    docker logs --tail 20 "$id" >&2
    exit 1
  fi
done
docker exec --user 101:101 "$id" sh -ec 'test -r /opt/profiles/mobile.py && test -r /base/config/houjia.local-template.ini && test -r /run/subconverter/geosite.dat'
python3 deploy/nas/test-version.py "$port"
python3 deploy/nas/test-conversion.py "$port"
python3 deploy/nas/test-profiles.py "$profiles"
