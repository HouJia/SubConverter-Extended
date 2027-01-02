from urllib.parse import urlencode
from urllib.request import build_opener,ProxyHandler
from pathlib import Path
import yaml
import sys
port=sys.argv[1].split(':')[-1]
for proto,link in [('anytls','anytls://test@demo.example.org:443?sni=demo.example.org#Sample'),('tuic','tuic://00000000-0000-4000-8000-000000000001:test@demo.example.org:443?sni=demo.example.org#Sample'),('hy2','hysteria2://test@demo.example.org:443?obfs=salamander&obfs-password=test&sni=demo.example.org#Sample'),('vless','vless://00000000-0000-4000-8000-000000000001@demo.example.org:443?type=tcp&security=tls&sni=demo.example.org#Sample'),('provider','https://example.org/sub'),('known','provider:订阅 · 示例节点,https://example.org/known'),('socks5','socks5://demo:pass@demo.example.org:1080#Sample'),('solo','socks://demo:pass@home.example.org:1080#国内金域'),('compact','https://example.org/known|socks://demo:pass@home.example.org:1080#国内金域')]:
 try:
  query=urlencode(dict(target='clash',url=link,config='config/houjia.local-template.ini',expand='false',ua='ClashMeta/1.19'))
  data=build_opener(ProxyHandler({})).open('http://127.0.0.1:'+port+'/sub?'+query,timeout=60).read()
  c=yaml.safe_load(data)
  assert len(c['rules'])>100 and c['rules'][-1].startswith('MATCH,')
  provider = c['rule-providers']['reject']
  assert provider['url']=='https://cdn.jsdelivr.net/gh/Loyalsoldier/clash-rules@release/reject.txt'
  assert provider['behavior']=='domain' and provider['format']=='yaml' and provider['interval']==86400
  assert 'RULE-SET,reject,系统 · 广告拦截' in c['rules']
  assert 'GEOSITE,category-ads-all,系统 · 广告拦截' in c['rules']
  assert 'GEOSITE,cursor,大厂 · Cursor' in c['rules'] and 'GEOSITE,xai,大厂 · Cursor' in c['rules']
  assert 'DOMAIN,accounts.spacexsi.com,大厂 · Cursor' in c['rules']
  assert 'DOMAIN-SUFFIX,grokusercontent.com,大厂 · Cursor' in c['rules']
  groups=c['proxy-groups']
  order={g['name']:i for i,g in enumerate(groups)}
  by_name = {g['name']:g for g in groups}
  assert len(order)==len(groups)
  assert groups[-1]['name']=='GLOBAL'
  assert '系统 · QUIC 控制' not in order
  for port_number in (3478,5349,19302):
   assert c['rules'].count(f'AND,((NETWORK,udp),(DST-PORT,{port_number})),系统 · WebRTC')==1
  assert sum('DST-PORT,443' in r and r.endswith(',REJECT') for r in c['rules'])==1
  assert not any('国内金域' in g.get('proxies',[]) for g in groups if g['type']=='url-test')
  compact=proto in ('compact','solo')
  best='底座 · 自动最优'
  relay='国内金域'
  assert by_name['验证 · 期望代理']['proxies'][0]==best
  assert by_name['办公 · 滴滴内网']['proxies'][0]=='DIRECT'
  assert by_name['验证 · 期望直连']['proxies'][0]=='DIRECT'
  assert by_name['大厂 · Apple']['proxies'][0]==(relay if compact else '底座 · 国内直连')
  assert by_name['底座 · 国内直连']['proxies'][0]==(relay if compact else 'DIRECT')
  assert by_name['底座 · 海外代理']['proxies'][0]==(relay if compact else best)
  for name in ('大厂 · Google','大厂 · TikTok'):
   assert by_name[name]['proxies'][0]=='底座 · 海外代理'
   assert relay not in by_name[name]['proxies']
  for name in ('场景 · AI 服务','大厂 · Cursor'):
   assert 'DIRECT' not in by_name[name]['proxies']
   assert '地区 · 其它国家' not in by_name[name]['proxies']
   if compact:assert by_name[name]['proxies'][0]==relay
  assert 'DIRECT' not in by_name[best].get('proxies',[])
  assert 'DIRECT' not in by_name['GLOBAL']['proxies']
  assert by_name['GLOBAL']['proxies'][0]==best
  assert by_name['GLOBAL']['proxies'][-1]=='REJECT'
  assert (relay in by_name['GLOBAL']['proxies'])==compact
  assert all(g['icon'].startswith('https://') for g in groups[:-1])
  assert len({g['icon'] for g in groups[:-1]}) == len(groups) - 1
  if compact:
   assert {g['name'] for g in groups[:-1] if not g.get('hidden')}=={
    '场景 · AI 服务','大厂 · Cursor','验证 · 期望代理','验证 · 期望直连','办公 · 滴滴内网',
    '大厂 · Apple','底座 · 国内直连','底座 · 海外代理','系统 · 拦截','系统 · 漏网之鱼','场景 · 学术与数据'}
   assert c['rules'].count('DOMAIN,home.example.org,DIRECT')==1
   assert c['proxies'][0]['name']==relay
  if proto=='solo':
   assert not c.get('proxy-providers')
   assert not any(k.startswith('地区 · ') for k in order)
   assert by_name[best]['proxies']==['REJECT']
   assert by_name['GLOBAL']['proxies']==[best,relay,'REJECT']
  if proto in ('known','compact'):
   assert by_name['地区 · 美国节点']['filter']=='^(?:美国一|美国二)$'
   assert '地区 · 其它国家' not in order
   assert '地区 · 美国节点' in by_name['GLOBAL']['proxies']
   assert by_name['GLOBAL']['use']==list(c['proxy-providers'])
   assert by_name['场景 · AI 服务']['proxies'][0]==(relay if compact else '地区 · 美国节点')
   if compact:assert not next(iter(c['proxy-providers'].values()))['health-check']['enable']
  if proto=='known':assert list(c['proxy-providers'])==['订阅 · 示例节点']
  if proto in ('provider','known','compact'):
   assert by_name[best]['empty-fallback']=='REJECT'
   assert by_name[best].get('use')
  elif not compact:
   assert 'DOMAIN,demo.example.org,DIRECT' in c['rules']
   assert c['proxies'][0]['name'] in by_name['GLOBAL']['proxies']
   assert c['proxies'][0]['type']==('hysteria2' if proto=='hy2' else proto)
   if proto=='hy2':assert c['proxies'][0]['obfs']=='salamander'
  print(proto,'OK')
 except Exception as exc:
  raise RuntimeError(proto) from exc
