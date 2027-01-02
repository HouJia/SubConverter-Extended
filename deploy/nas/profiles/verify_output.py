"""Refuse partial conversion, including unsupported node types and missing countries."""
import json
import sys
import yaml

data = json.load(sys.stdin)
cfg = yaml.safe_load(data['clash'])
groups = {g['name']:g for g in cfg['proxy-groups']}
if len(cfg.get('proxies', [])) != data['expected']:
    raise ValueError('missing node')
if set(cfg.get('proxy-providers', {})) != set(data['providers']):
    raise ValueError('missing provider')
if data['snapshot']:
    for region in data['snapshot']['regions']:
        entry = groups[region['name']]
        if entry.get('filter') != region['filter'] or set(entry.get('use', [])) != set(data['providers']):
            raise ValueError('incomplete region')
    if set(groups['GLOBAL'].get('use', [])) != set(data['providers']):
        raise ValueError('incomplete global group')
print('ok')
