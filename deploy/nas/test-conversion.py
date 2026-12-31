from urllib.parse import urlencode
from urllib.request import build_opener,ProxyHandler
from pathlib import Path
import yaml
import sys
port=sys.argv[1].split(':')[-1]
for proto,link in [('anytls','anytls://test@demo.example.org:443?sni=demo.example.org#Sample'),('tuic','tuic://00000000-0000-4000-8000-000000000001:test@demo.example.org:443?sni=demo.example.org#Sample'),('hy2','hysteria2://test@demo.example.org:443?obfs=salamander&obfs-password=test&sni=demo.example.org#Sample'),('vless','vless://00000000-0000-4000-8000-000000000001@demo.example.org:443?type=tcp&security=tls&sni=demo.example.org#Sample'),('provider','https://example.org/sub'),('known','https://example.org/known')]:
 try:
  query=urlencode(dict(target='clash',url=link,config='config/houjia.local-template.ini',expand='false',ua='ClashMeta/1.19'))
  data=build_opener(ProxyHandler({})).open('http://127.0.0.1:'+port+'/sub?'+query,timeout=10).read()
  c=yaml.safe_load(data)
  assert len(c['rules'])>100 and c['rules'][-1].startswith('MATCH,')
  groups=c['proxy-groups']
  order={g['name']:i for i,g in enumerate(groups)}
  if proto=='known':
   assert len(order)==25
   assert all(not any(k in v for k in ['香港节点','台湾节点','日本节点','新加坡节点','其它国家','原生 ISP']) for g in groups for v in [g['name']]+g.get('proxies',[]))
  if proto=='provider':assert len(order)==31
  assert all('1f9e0.png' in g['icon'] for g in groups if '境外 AI' in g['name'])
  assert all(g['icon'].startswith('https://') for g in groups)
  assert all(order[v]<order[g['name']] for g in groups for v in g.get('proxies',[]) if v in order)
  if proto in ('provider','known'):
   dynamic=[g for g in c['proxy-groups'] if g.get('use') and not g.get('proxies')]
   assert len(dynamic)>=(2 if proto=="known" else 8) and all(g.get('empty-fallback')=='REJECT' for g in dynamic)
  else:
   assert c['proxies'][0]['type']==('hysteria2' if proto=='hy2' else proto)
   if proto=='hy2':assert c['proxies'][0]['obfs']=='salamander'
  print(proto,'OK')
 except Exception as exc:
  raise RuntimeError(proto) from exc
