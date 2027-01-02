#!/bin/sh
set -eu
if [ -f /etc/subconverter/publish.sha256 ]; then
  test -d /var/lib/subconverter/profiles
  LD_LIBRARY_PATH= node /opt/profiles/store.mjs >/dev/null 2>&1 &
fi
exec /usr/local/bin/start-subconverter
