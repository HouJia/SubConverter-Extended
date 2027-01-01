from urllib.parse import urlencode
from urllib.request import build_opener,ProxyHandler
from pathlib import Path
import yaml
import sys
port=sys.argv[1].split(':')[-1]
for proto,link in [('anytls','anytls://test@demo.example.org:443?sni=demo.example.org#Sample'),('tuic','tuic://00000000-0000-4000-8000-000000000001:test@demo.example.org:443?sni=demo.example.org#Sample'),('hy2','hysteria2://test@demo.example.org:443?obfs=salamander&obfs-password=test&sni=demo.example.org#Sample'),('vless','vless://00000000-0000-4000-8000-000000000001@demo.example.org:443?type=tcp&security=tls&sni=demo.example.org#Sample'),('provider','https://example.org/sub'),('known','provider:订阅 · 示例节点,https://example.org/known'),('compact','https://example.org/known|socks://demo:pass@home.example.org:1080#国内%20·%20南方中转')]:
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
  if proto in ('known','compact'):
   assert len(order)==27
   assert all(not any(k in v for k in ['香港节点','台湾节点','日本节点','新加坡节点','其它国家','原生 ISP']) for g in groups for v in [g['name']]+g.get('proxies',[]))
  if proto=='provider':assert len(order)==28
  if proto=='known':
   assert list(c['proxy-providers'])==['订阅 · 示例节点']
   assert all(g.get('use')==['订阅 · 示例节点'] for g in groups[1:])
  assert all('1f9e0.png' in g['icon'] for g in groups if 'AI 服务' in g['name'])
  assert all(g['icon'].startswith('https://') for g in groups)
  expected=[l.split('=',1)[1].split(chr(96))[0] for l in Path('deploy/nas/config-template.ini').read_text().splitlines() if l.startswith('custom_proxy_group=')]
  assert list(order)==[name for name in expected if name in order]
  assert len(order)==len(groups)
  assert len(expected)==28 and expected[9].endswith('最优节点')
  if proto in ('known','provider'):
   assert groups[9]['name']==expected[9]
  assert all(name.startswith('地区 · ') or name.endswith('原生 ISP') for name in expected if name not in order)
  assert groups[0]['name']=='系统 · QUIC 控制'
  assert c['rules'].count('GEOSITE,tencent,底座 · 国内出口')==1
  for name in ('大厂 · 苹果','办公 · 滴滴内网','验证 · 期望直连'):
   choices=groups[order[name]]['proxies']
   assert choices[0]=='DIRECT' and '底座 · 国内出口' in choices
  cursor=groups[order['大厂 · Cursor']]['proxies']
  assert cursor[0]=='底座 · 代理出口' and 'DIRECT' in cursor
  assert 'DIRECT' not in groups[order['场景 · AI 服务']]['proxies']
  for name in ('大厂 · 谷歌','大厂 · TikTok'):
   choices=groups[order[name]]['proxies']
   assert '底座 · 代理出口' in choices
   assert choices[0]==('地区 · 美国节点' if '地区 · 美国节点' in order else '底座 · 代理出口')
  if proto in ('known','compact'):
   assert '地区 · 美国节点' in groups[order['大厂 · 谷歌']]['proxies']
   assert groups[order['大厂 · TikTok']]['proxies'][0]=='地区 · 美国节点'
  assert c['rules'][-1]=='MATCH,系统 · 漏网之鱼'
  assert 'DIRECT' not in groups[8].get('proxies',[])
  assert '底座 · 国内出口' not in groups[8].get('proxies',[])
  if proto in ('known','compact'):
   assert groups[-1]['filter']=='^(?:美国一|美国二)$'
  optimum=next(g for g in groups if g['name'].endswith('最优节点'))
  assert 'DIRECT' not in optimum.get('proxies',[])
  assert all(v in order or v in ('DIRECT','REJECT','PASS','REJECT-DROP') or v in {p['name'] for p in c.get('proxies',[])} for g in groups for v in g.get('proxies',[]))
  if proto=='compact':
   assert len([g for g in groups if not g.get('hidden')])==13
   assert groups[7]['proxies'][0]==groups[8]['proxies'][0]=='国内 · 南方中转'
   assert c['rules'][4]=='DOMAIN,home.example.org,DIRECT'
   assert c['proxies'][0]['name']=='国内 · 南方中转'
   assert all('国内 · 南方中转' in g['exclude-filter'] for g in groups if g['type']=='url-test')
   assert all('国内 · 南方中转' not in g.get('proxies',[]) for g in groups if g['name'] not in ('底座 · 国内出口','底座 · 代理出口'))
  if proto in ('provider','known','compact'):
   dynamic=[g for g in c['proxy-groups'] if g.get('use') and not g.get('proxies')]
   assert len(dynamic)>=(3 if proto=="provider" else 2) and all(g.get('empty-fallback')=='REJECT' for g in dynamic)
  else:
   assert c['proxies'][0]['type']==('hysteria2' if proto=='hy2' else proto)
   if proto=='hy2':assert c['proxies'][0]['obfs']=='salamander'
  print(proto,'OK')
 except Exception as exc:
  raise RuntimeError(proto) from exc
