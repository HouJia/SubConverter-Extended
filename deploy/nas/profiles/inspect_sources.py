"""Validate provider data before deriving groups from the current refresh."""
import json
import sys
import yaml

names = []
proxies = []
endpoints = set()
for raw in json.load(sys.stdin):
    nodes = yaml.safe_load(raw)['proxies']
    if not isinstance(nodes, list) or not nodes:
        raise ValueError('empty source')
    for node in nodes:
        name = node['name']
        server = node['server']
        if not isinstance(name, str) or not name.strip() or name in names:
            raise ValueError('invalid or duplicate node')
        if not isinstance(server, str) or not server or any(c in server for c in ',\r\n'):
            raise ValueError('invalid endpoint')
        proxies.append(node)
        names.append(name)
        endpoints.add(server)
print(json.dumps({'nodes': proxies, 'names': names, 'endpoints': sorted(endpoints)}, ensure_ascii=False))
