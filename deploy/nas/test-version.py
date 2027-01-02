"""Test the browser and OpenClash response types after readiness."""
import sys
from urllib.request import Request, build_opener, ProxyHandler

client = build_opener(ProxyHandler({}))
base = 'http://' + sys.argv[1]

def read(path, headers, expected):
    with client.open(Request(base + path, headers=headers), timeout=10) as response:
        assert response.headers.get_content_type() == expected, (path, expected)
        return response.read()

plain = read('/version.txt', {}, 'text/plain')
assert b'SubConverter-Extended' in plain
headers = {'Accept': 'text/plain, */*'}
assert read('/version', headers, 'text/plain') == plain
headers.update({'Origin': 'https://openclash.local', 'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Dest': 'empty', 'User-Agent': 'OpenClash Subconverter Version Check'})
assert read('/version', headers, 'text/plain') == plain
assert b'<!doctype html>' in read('/version', {'Accept': 'text/html'}, 'text/html').lower()
print('version probes OK')
