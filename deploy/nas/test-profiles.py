"""Use the real container entrypoint and confirm private generation without credentials."""
import base64
import json
import sys
from urllib.request import Request, build_opener, ProxyHandler
from urllib.error import HTTPError

base = 'http://' + sys.argv[1] + '/subapi/profiles/v1/'
client = build_opener(ProxyHandler({}))
headers = {'Authorization': 'test-only', 'Content-Type': 'application/json'}
profile = dict(edition='work', sources=[], nodes=[], links=[], homeOnly=True, includeHome=True,
               home='socks5://demo:sample@home.example.org:1080', format='anywhere')
with client.open(Request(base, data=json.dumps(profile).encode(), headers=headers), timeout=20) as r:
    assert r.status == 201
    ident = r.read().decode()
with client.open(base + ident, timeout=20) as r:
    assert base64.b64decode(r.read()).decode().startswith(profile['home'] + '#')
try:
    client.open(Request(base + ident + '/edit', data=b'{}'), timeout=10)
except HTTPError as e:
    assert e.code == 403
else:
    raise AssertionError('unauthorized read')
print('profiles OK')
