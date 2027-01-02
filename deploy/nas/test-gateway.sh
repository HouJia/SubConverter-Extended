#!/usr/bin/env bash
# Exercise the LAN-only route against a dummy upstream on the same isolated container.
set -euo pipefail
cd "$(dirname "$0")/../.."
docker run --rm --network none -i --entrypoint sh nginx:stable-alpine -ec '
  cat >/tmp/lan.conf
  sed -i "s/192.168.0.8/127.0.0.1/;s/subconverter:18531/127.0.0.1:18531/" /tmp/lan.conf
  cat >/tmp/test.conf <<EOF
events {}
http {
  server { listen 127.0.0.1:18531; location / { return 200 "profile"; } }
  server { listen 127.0.0.1:8080; include /tmp/lan.conf; location / { return 404; } }
}
EOF
  nginx -c /tmp/test.conf -t
  nginx -c /tmp/test.conf
  url=http://127.0.0.1:8080/subapi/profiles/v1/$(printf "%043d" 0).yaml
  test "$(wget -qO- "$url")" = profile
  for path in "$url/edit" "$url/preview" "$url?x=1"; do
    if wget -qO- "$path"; then exit 1; fi
  done
  if wget --post-data=abc -qO- "$url"; then exit 1; fi
  sed -i "s/127.0.0.1;/192.168.0.8;/" /tmp/lan.conf
  nginx -c /tmp/test.conf -s reload
  sleep 1
  if wget -qO- "$url"; then exit 1; fi
' < deploy/nas/profiles/gateway-lan.conf
