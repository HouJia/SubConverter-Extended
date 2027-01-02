"""Render one native profile from a locally converted Clash document."""
import json
from pathlib import Path
import re
import sys

import yaml
from geosite import read_sites

request = json.load(sys.stdin)
cfg = yaml.safe_load(request['clash'])
geosite = Path(sys.argv[1])
nodes = yaml.safe_load(request['provider'])['proxies'] if request['provider'] else []
hy = [n for n in nodes if n['type'] == 'hysteria2']
homes = cfg.get('proxies', [])
home = homes[0] if homes else None
H = '国内金域'
US = '地区 · 美国节点'
BEST = '底座 · 自动最优'
STOP = '系统 · 拦截'
WEB = '系统 · WebRTC'
AD = '系统 · 广告拦截'
APP = '系统 · 应用遥测净化'
CATCH = '系统 · 漏网之鱼'
WORK = '办公 · 滴滴内网'
D = 'DIRECT'
R = 'REJECT'
URL = 'https://www.gstatic.com/generate_204'
if len(homes) > 1 or home and (home['type'] != 'socks5' or home['name'] != H):
    raise ValueError('invalid home')
if bool(home) != request['includeHome'] or not (home or hy):
    raise ValueError('missing endpoint')
if nodes and (len(nodes) != 3 or len(hy) != 2 or nodes[0]['type'] != 'vless'):
    raise ValueError('unsupported node inventory')
if len({n['name'] for n in hy}) != len(hy):
    raise ValueError('duplicate node names')
for n in ([home] if home else []) + hy:
    if not re.fullmatch(r'[a-zA-Z0-9_.-]+', n['server']) or not re.fullmatch(r'[a-zA-Z0-9_ ·\u4e00-\u9fff-]+', n['name']):
        raise ValueError('invalid name or address')
    if not isinstance(n['port'], int) or not 1 <= n['port'] <= 65535:
        raise ValueError('invalid port')
    if any(re.search(r'[,\s;#"\\]', str(n[k])) for k in ('username', 'password', 'obfs-password', 'sni') if k in n):
        raise ValueError('invalid node field')
for n in hy:
    if n['obfs'] != 'salamander' or n['alpn'] != ['h3'] or not n['name'].startswith('nlg-美国-'):
        raise ValueError('unsupported HY2')
if len(cfg.get('proxy-providers', {})) != int(bool(nodes)):
    raise ValueError('unexpected provider')

def save(name, body):
    sys.stdout.write(body)

wanted = {r.split(",")[1].upper() for r in cfg["rules"] if r.startswith("GEOSITE,")}
sites = read_sites(geosite, wanted)
def select_rules():
    seen = set()
    for line in cfg['rules']:
        a = line.split(',')
        typ = a[0]
        if typ.startswith('PROCESS') or typ in ('AND', 'MATCH', 'RULE-SET'):
            continue
        key = a[1]
        target = a[2]
        if typ == 'GEOSITE' and key in ('geolocation-!cn', 'cn'):
            continue
        if typ == 'GEOIP' and key == 'private':
            items = [('IP-CIDR', val) for val in ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '169.254.0.0/16']] + [('IP-CIDR6', val) for val in ['fc00::/7', 'fe80::/10', '::1/128']]
        else:
            items = sites[key.upper()] if typ == 'GEOSITE' else [(typ, key)]
        for (typ0, val) in items:
            if (typ0, val) in seen:
                continue
            seen.add((typ0, val))
            yield (typ0, val, target)
mobile = list(select_rules())
names = [n['name'] for n in hy]

def choices():
    ret = {}
    for g in cfg['proxy-groups']:
        k = g['name']
        if k in (BEST, US, 'GLOBAL'):
            continue
        vals = list(g['proxies'])
        if not home:
            vals = [v for v in vals if v != H]
        if not names:
            vals = [v for v in vals if v not in (BEST, US)]
        if g.get('use'):
            vals = vals[:-1] + names + vals[-1:]
        if not vals:
            vals = [R]
        ret[k] = vals
    return ret
groups = choices()

def endpoint(n):
    return f"{n['server']}:{n['port']}"

def egern():
    """Egern 保留独立的协议和端口动作。"""
    items = [{'socks5': dict(name=H, server=home['server'], port=home['port'], username=home['username'], password=home['password'], udp_relay=True)}] if home else []
    for n in hy:
        items.append({'hysteria2': dict(name=n['name'], server=n['server'], port=n['port'], auth=n['password'], sni=n['sni'], obfs='salamander', obfs_password=n['obfs-password'], skip_tls_verify=False)})
    pools = [{'auto_test': dict(name=k, policies=names, interval=300, tolerance=50, latency_test_url=URL)} for k in (BEST, US)] if names else []
    pools += [{'select': dict(name=k, policies=vs, hidden=k not in ('场景 · AI 服务', '大厂 · Cursor', '验证 · 期望代理', '验证 · 期望直连', '办公 · 滴滴内网', '大厂 · Apple', '底座 · 国内直连', '底座 · 海外代理', '系统 · 拦截', '系统 · 漏网之鱼', '场景 · 学术与数据'))} for (k, vs) in groups.items()]
    rs = []
    types = {'DOMAIN': 'domain', 'DOMAIN-SUFFIX': 'domain_suffix', 'DOMAIN-KEYWORD': 'domain_keyword', 'GEOIP': 'geoip', 'IP-CIDR': 'ip_cidr', 'IP-CIDR6': 'ip_cidr6'}
    for (typ, value, target) in mobile:
        if typ == 'GEOIP':
            value = value.upper()
        rs.append({types[typ]: dict(match=value, policy=target)})
    for port in ['3478', '5349', '19302']:
        rs.insert(0, {'and': dict(match=[{'protocol': {'match': 'udp'}}, {'dest_port': {'match': port}}], policy=WEB)})
    rs.insert(0, {'and': dict(match=[{'protocol': {'match': 'udp'}}, {'dest_port': {'match': '443'}}, {'not': {'match': {'geoip': {'match': 'CN'}}}}], policy=R)})
    rs.append({'default': {'policy': CATCH}})
    save('Egern.yaml', yaml.safe_dump(dict(proxies=items, policy_groups=pools, rules=rs), allow_unicode=True, sort_keys=False, width=4096))

def textapp(q):
    """Quantumult X 和 Loon 共用域名顺序，节点和分组按各自语法输出。"""
    if q:
        text = ['[general]', 'server_check_url = ' + URL, 'fallback_udp_policy = reject', 'udp_drop_list = 3478, 5349, 19302, QUIC', '', '[server_local]']
        if home:
            text.append(f"socks5 = {endpoint(home)}, username={home['username']}, password={home['password']}, udp-relay=true, tag={H}")
        for n in hy:
            text.append(f"hysteria2 = {endpoint(n)}, password={n['password']}, salamander-password={n['obfs-password']}, tls-host={n['sni']}, tls-verification=true, udp-relay=true, tag={n['name']}")
        text += ['', '[policy]']
        if names:
            text += [f"url-latency-benchmark = {k}, {', '.join(names)}, check-interval=300, tolerance=50" for k in (BEST, US)]
        text += ['static = ' + k + ', ' + ', '.join((x.lower() if x in (D, R) else x for x in vs)) for (k, vs) in groups.items()]
        text += ['', '[filter_local]']
        types = {'DOMAIN': 'host', 'DOMAIN-SUFFIX': 'host-suffix', 'DOMAIN-KEYWORD': 'host-keyword', 'GEOIP': 'geoip', 'IP-CIDR': 'ip-cidr', 'IP-CIDR6': 'ip6-cidr'}
    else:
        text = ['[General]', 'proxy-test-url = ' + URL, 'test-timeout = 5', '', '[Proxy]']
        if home:
            text.append(f'''{H} = socks5,{home['server']},{home['port']},{home['username']},"{home['password']}",over-tls=false,udp=true,block-quic=true''')
        for n in hy:
            text.append(f'''{n['name']} = Hysteria2,{n['server']},{n['port']},"{n['password']}",sni={n['sni']},salamander-password="{n['obfs-password']}",skip-cert-verify=false,udp=true,block-quic=true''')
        text += ['', '[Proxy Group]']
        if names:
            text += [f"{k} = url-test,{','.join(names)},url={URL},interval=300,tolerance=50" for k in (BEST, US)]
        text += [k + ' = select,' + ','.join(vs) for (k, vs) in groups.items()]
        text += ['', '[Rule]']
        types = {'DOMAIN': 'DOMAIN', 'DOMAIN-SUFFIX': 'DOMAIN-SUFFIX', 'DOMAIN-KEYWORD': 'DOMAIN-KEYWORD', 'GEOIP': 'GEOIP', 'IP-CIDR': 'IP-CIDR', 'IP-CIDR6': 'IP-CIDR6'}
    for (typ, value, target) in mobile:
        if q and target in (D, R):
            target = target.lower()
        text.append(','.join([types[typ], value, target]))
    text.append(('final' if q else 'FINAL') + ',' + CATCH)
    save(('QuantumultX' if q else 'Loon') + '.conf', '\n'.join(text) + '\n')
if request['format'] in ('singbox','xray'):
    from cores import core
    print(json.dumps(core(request['format'], nodes, home, cfg, mobile), ensure_ascii=False))
elif request['format'] == 'egern':
    egern()
else:
    textapp(request['format'] == 'quanx')
