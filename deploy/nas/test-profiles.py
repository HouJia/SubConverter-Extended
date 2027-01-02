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


with client.open(Request(base + ident + '/edit', data=b'{}', headers={
    'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json'}), timeout=10) as r:
    assert json.loads(r.read())['input']['home'] == profile['home']

# Validate the installed renderers, including a single SOCKS endpoint.
for fmt in ('loon', 'quanx', 'egern'):
    profile['format'] = fmt
    with client.open(Request(base, data=json.dumps(profile).encode(), headers=headers), timeout=30) as r:
        ident = r.read().decode()
    with client.open(base + ident, timeout=30) as r:
        content = r.read().decode()
    if fmt == 'quanx':
        for section in ('dns', 'server_local', 'policy', 'filter_local', 'mitm'):
            assert content.count('[' + section + ']') == 1
        assert 'socks5 =' in content
    elif fmt == 'loon':
        for port in ('3478', '5349', '19302'):
            assert f'AND,((PROTOCOL,UDP),(DEST-PORT,{port})),' in content
    else:
        import yaml
        assert yaml.safe_load(content)['proxies'][0]['socks5']['name'] == '国内金域'
# Add a real SS node to a single-home profile and exercise all three formats.
profile.update(homeOnly=False, nodes=[dict(name='美国测试', type='ss', server='ss.example.org',
               port=443, cipher='aes-256-gcm', password='sample-only', udp=True)])
for fmt in ('loon', 'quanx', 'egern'):
    profile['format'] = fmt
    with client.open(Request(base, data=json.dumps(profile).encode(), headers=headers), timeout=30) as r:
        ident = r.read().decode()
    with client.open(base + ident, timeout=30) as r:
        content = r.read().decode()
    if fmt == 'egern':
        node = yaml.safe_load(content)['proxies'][1]['shadowsocks']
        assert node['method']=='aes-256-gcm' and node['udp_relay']
    elif fmt == 'loon':
        assert '美国测试 = Shadowsocks,ss.example.org,443,aes-256-gcm,' in content
    else:
        assert 'shadowsocks = ss.example.org:443, method=aes-256-gcm,' in content
print('profiles OK')
