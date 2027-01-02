"""Native core output for the supported NLG and household inventories."""
H = '国内金域'
US = '地区 · 美国节点'
BEST = '底座 · 自动最优'
STOP = '系统 · 拦截'
AD = '系统 · 广告拦截'
APP = '系统 · 应用遥测净化'
CATCH = '系统 · 漏网之鱼'
WORK = '办公 · 滴滴内网'
D = 'DIRECT'
R = 'REJECT'
URL = 'https://www.gstatic.com/generate_204'

def core(format, nodes, home, cfg, rules):
    if format == 'singbox':
        return sbox(nodes, home, cfg, rules)
    return xray(nodes, home, rules)

def sbox(nodes, home, cfg, rules):
    """生成客户端导入的 TUN 配置，不开放控制端口。"""
    outbounds = [{'type': 'direct', 'tag': D}]
    if home:
        outbounds.append(dict(type='socks', tag=H, server=home['server'], server_port=home['port'],
                              username=home.get('username',''), password=home.get('password','')))
    for n in nodes:
        obj = dict(type=n['type'], tag=n['name'], server=n['server'], server_port=n['port'])
        if n['type'] == 'vless':
            rea = n['reality-opts']
            obj.update(uuid=n['uuid'], flow=n['flow'], tls=dict(enabled=True, server_name=n['servername'], utls=dict(enabled=True, fingerprint=n['client-fingerprint']), reality=dict(enabled=True, public_key=rea['public-key'], short_id=rea['short-id'])))
        else:
            obj.update(password=n['password'], obfs=dict(type='salamander', password=n['obfs-password']), tls=dict(enabled=True, server_name=n['sni'], alpn=n['alpn']))
        outbounds.append(obj)
    tags = [n['name'] for n in nodes]
    for k in ((BEST, US) if tags else ()):
        outbounds.append(dict(type='urltest', tag=k, outbounds=tags, url=URL, interval='5m', tolerance=50))
    for g in cfg['proxy-groups']:
        k = g['name']
        if k in (BEST, US, 'GLOBAL'):
            continue
        options = list(g['proxies'])
        if g.get('use'):
            options = options[:-1] + tags + options[-1:]
        options = [x for x in options if x != R and (tags or x not in (BEST, US))]
        if options:
            outbounds.append(dict(type='selector', tag=k, outbounds=options, default=options[0]))
    rs = [{'action': 'sniff', 'timeout': '300ms'}]
    for port in (3478, 5349, 19302):
        rs.append(dict(network='udp', port=port, action='reject'))
    rs.append(dict(network='udp', port=443, action='reject'))
    last = None
    for (kind, val, target) in rules:
        if kind == 'GEOIP':
            continue
        key = {'DOMAIN': 'domain', 'DOMAIN-SUFFIX': 'domain_suffix', 'DOMAIN-KEYWORD': 'domain_keyword', 'IP-CIDR': 'ip_cidr', 'IP-CIDR6': 'ip_cidr'}[kind]
        if last != (key, target):
            rule = {key: [], 'action': 'reject'} if target in (R, AD, APP, STOP) else {key: [], 'action': 'route', 'outbound': target}
            rs.append(rule)
            last = (key, target)
        rule[key].append(val)
    doc = dict(log={'level':'warn'}, outbounds=outbounds,
               route=dict(rules=rs, final=CATCH, auto_detect_interface=True))
    doc['inbounds'] = [dict(type='tun', tag='tun', address=['172.19.0.1/30'],
                           auto_route=True, stack='system')]
    doc['dns'] = {'servers': [{'type': 'local', 'tag': 'system'}], 'final': 'system'}
    doc['route']['rules'].insert(1, {'protocol': 'dns', 'action': 'hijack-dns'})
    return doc

def xray(nodes, home, rules):
    """使用明确的 SOCKS 出口及兜底，避免意外落到第一条出站。"""
    ids = ['proxy-vless', 'proxy-hy2-443', 'proxy-hy2']
    outbound = [dict(protocol='blackhole', tag='block'), dict(protocol='freedom', tag='direct')]
    selected = 'home' if home else ids[0]
    if home:
        outbound.append(dict(protocol='socks', tag='home', settings={
            'address':home['server'], 'port':home['port'], 'user':home.get('username',''),
            'pass':home.get('password','')}))
    for (tag, n) in zip(ids, nodes):
        if n['type'] == 'vless':
            rea = n['reality-opts']
            stream = dict(method='raw', security='reality', realitySettings=dict(serverName=n['servername'], fingerprint=n['client-fingerprint'], password=rea['public-key'], shortId=rea['short-id']))
            obj = dict(protocol='vless', tag=tag, settings=dict(address=n['server'], port=n['port'], id=n['uuid'], encryption='none', flow=n['flow']), streamSettings=stream)
        else:
            stream = dict(method='hysteria', security='tls', tlsSettings=dict(serverName=n['sni'], alpn=n['alpn']), hysteriaSettings=dict(version=2, auth=n['password']), finalmask={'udp': [dict(type='salamander', settings=dict(password=n['obfs-password']))]})
            obj = dict(protocol='hysteria', tag=tag, settings=dict(version=2, address=n['server'], port=n['port']), streamSettings=stream)
        outbound.append(obj)
    rr = [dict(type='field', network='udp', port='443,3478,5349,19302', outboundTag='block')]
    last = None
    for (kind, val, target) in rules:
        if kind == 'GEOIP':
            continue
        key = 'ip' if kind.startswith('IP-') else 'domain'
        tag = 'block' if target in (R, AD, APP, STOP) else 'direct' if target in (D, WORK) else selected
        if (key, tag) != last:
            rule = {'type': 'field', key: [], 'outboundTag': tag}
            rr.append(rule)
            last = (key, tag)
        rule[key].append({'DOMAIN': 'full:', 'DOMAIN-SUFFIX': 'domain:', 'DOMAIN-KEYWORD': ''}.get(kind, '') + val)
    rr.append(dict(type='field', network='tcp,udp', outboundTag=selected))
    return dict(log={'loglevel':'warning'}, inbounds=[dict(listen='127.0.0.1', port=17894,
                protocol='socks', settings=dict(auth='noauth', udp=True),
                sniffing=dict(enabled=True, destOverride=['http', 'tls', 'quic'], routeOnly=True))],
                outbounds=outbound, routing=dict(domainStrategy='AsIs', rules=rr))
