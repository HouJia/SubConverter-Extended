import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {storage} from './store.mjs'
import {convert} from './convert.mjs'
async function fixture(input) {
 return convert(input,async url=>{
  const args=new URL(url).searchParams
  const [source,entry]=args.get('url').split('|')
  const output={'proxy-providers':{base:{url:source}},'proxy-groups':[],rules:['MATCH,DIRECT']}
  if(input.homeOnly) {
    assert.equal(input.sources.length,0)
    delete output['proxy-providers']
    output.proxies=[{server:new URL(source).hostname}]
  }
  if(entry) output.proxies=[{server:new URL(entry).hostname}]
  return new Response('proxy-groups: []\nrules: [MATCH]\n#'+JSON.stringify(output))
 })
}
test('同域私有订阅需要授权生成和撤销，禁止枚举，原文回读',async()=>{
 const root=mkdtempSync(tmpdir()+'/profiles-')
 const authorization='Bearer sample'
 const digest=createHash('sha256').update(authorization).digest('hex')
 const loadProfile=body=>JSON.parse(body.split('#').at(-1))
 const server=storage(root,digest, fixture)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
  const url='http://127.0.0.1:'+server.address().port+'/subapi/profiles/v1/'
  const body=JSON.stringify({format:'clash',edition:'work',homeOnly:true,home:'socks5://home.example:1080',nodes:[],sources:[]})
  const headers={authorization,'Content-Type':'application/json'}
  assert.equal((await fetch(url,{method:'POST',body})).status,403)
  assert.equal((await fetch(url,{method:'POST',headers,body:'bad'})).status,400)
  const r=await fetch(url,{method:'POST',body,headers})
  assert.equal(r.status,201)
  const file=url+await r.text()
  assert.equal(loadProfile(await (await fetch(file)).text()).proxies[0].server,'home.example')
  assert.equal((await fetch(url)).status,403)
  assert.equal((await fetch(file,{method:'DELETE'})).status,403)
  assert.equal((await fetch(file,{method:'DELETE',headers})).status,204)
  assert.equal((await fetch(file)).status,404)
 } finally { server.close();rmSync(root,{recursive:true}) }
})
test('同源简称直达，拒绝空值与未知账号，重发不改旧地址',async()=>{
 const root=mkdtempSync(tmpdir()+'/profiles-')
 const {writeFileSync}=await import('node:fs')
 const load=raw=>JSON.parse(raw.split('#').at(-1))
 writeFileSync(root+'/accounts.json',JSON.stringify({alpha:{source:'https://example.org/default',home:'socks5://home.example:1080'},beta:{source:'https://example.org/beta'},gamma:{source:'https://example.org/gamma'}}))
 const server=storage(root,'0'.repeat(64),fixture)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
  const url='http://127.0.0.1:'+server.address().port+'/subapi/profiles/v1/'
  const headers={'content-type':'application/json','x-subconverter-defaults':'1','sec-fetch-site':'same-origin'}
  assert.equal((await fetch(url,{headers})).status,403)
  assert.equal((await fetch(url,{method:'POST',headers,body:'{}'})).status,403)
  assert.equal((await fetch(url,{method:'POST',headers:{...headers,'sec-fetch-site':'cross-site'},body:'{}'})).status,403)
  const submit=(alias,edition)=>fetch(url,{method:'POST',headers,body:JSON.stringify({alias,edition,home:'',nodes:[],sources:[]})})
  assert.equal((await submit('','home')).status,403)
  assert.equal((await submit('absent','home')).status,403)
  assert.equal((await submit('beta','work')).status,422)
  const pair={edition:'work',sources:['https://example.org/default'],nodes:[],home:'socks5://home.example:1080',includeHome:true}
  assert.equal((await fetch(url,{method:'POST',headers,body:JSON.stringify(pair)})).status,201)
  assert.equal((await fetch(url,{method:'POST',headers,body:JSON.stringify({...pair,home:'socks5://other.example:1080'})})).status,403)
  const beta=await submit('beta','home')
  assert.equal(beta.status,201)
  const other=load(await (await fetch(url+await beta.text())).text())
  assert.equal(Object.values(other['proxy-providers'])[0].url,'https://example.org/beta')
  const keys=new Set()
  for(const [edition,sources,home] of [['home',[],''],['work',[],''],['work',[],''],['work',['https://example.org/new'],''],['work',[],'socks5://other.example:1080'],['work',['https://example.org/new'],'socks5://other.example:1080']]){
   const res=await fetch(url,{method:'POST',headers,body:JSON.stringify({edition,sources,home,nodes:[],alias:'alpha'})})
   assert.equal(res.status,201)
   const id=await res.text()
   keys.add(id)
   const profile=load(await (await fetch(url+id)).text())
   assert.equal(profile.proxies?.[0]?.server,edition==='home'?undefined:home?'other.example':'home.example')
   assert.equal(Object.values(profile['proxy-providers'])[0].url,sources[0]||'https://example.org/default')
  }
  assert.equal(keys.size,6)
  const submitSolo=body=>fetch(url,{method:'POST',headers,body:JSON.stringify({
    alias:'alpha',edition:'work',home:'',nodes:[],sources:[],homeOnly:true,...body
  })})
  const solo=await submitSolo({})
  assert.equal(solo.status,201)
  const profile=load(await (await fetch(url+await solo.text())).text())
  assert.equal(profile.proxies[0].server,'home.example')
  assert.equal(profile['proxy-providers'],undefined)
  assert.equal((await submitSolo({edition:'home',includeHome:true})).status,201)
  assert.equal((await submitSolo({sources:['https://example.org/extra']})).status,400)
 }finally{server.close();rmSync(root,{recursive:true})}
})

test('手机订阅只保存输入，三种格式各自刷新，旧路径关闭',async()=>{
 const root=mkdtempSync(tmpdir()+'/profiles-')
 const {writeFileSync,readFileSync}=await import('node:fs')
 const source='https://example.org/sample'
 writeFileSync(root+'/accounts.json',JSON.stringify({alpha:{source,home:'socks5://home.example:1080'}}))
 let calls=0
 const server=storage(root,'a'.repeat(64),async data=>JSON.stringify([data.format,!!data.home,++calls]))
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
  const base='http://127.0.0.1:'+server.address().port
  const url=base+'/subapi/profiles/v1/'
  const headers={'content-type':'application/json','x-subconverter-defaults':'1','sec-fetch-site':'same-origin'}
  const submit=data=>fetch(url,{method:'POST',headers,body:JSON.stringify({edition:'work',alias:'alpha',sources:[],nodes:[],home:'',...data})})
  for(const format of ['quanx','loon','egern']){
   for(const includeHome of [false,true]){
    const r=await submit({format,includeHome})
    assert.equal(r.status,201)
    const id=await r.text()
    assert.equal(id.endsWith('.yaml'),format==='egern')
    const stored=readFileSync(root+'/'+id,'utf8')
    assert.match(stored,/^profile-v3/)
    assert.doesNotMatch(stored,/proxy-groups:/)
    const one=await (await fetch(url+id)).json()
    const two=await (await fetch(url+id)).json()
    assert.deepEqual(one.slice(0,2),[format,includeHome])
    assert.equal(two[2],one[2]+1)
    assert.equal((await fetch(base+'/subw/profiles/v1/'+id)).status,404)
    assert.equal((await fetch(base+'/profiles/v1/'+id)).status,404)
   }
  }
  assert.equal((await submit({format:'loon',sources:['https://example.org/unregistered']})).status,403)
  assert.equal((await submit({format:'unknown'})).status,400)
 } finally {server.close();rmSync(root,{recursive:true})}
})

test('编辑需要独立授权，预览不改记录，提交后同一地址读取新版',async()=>{
 const root=mkdtempSync(tmpdir()+'/profiles-')
 const authorization='Bearer editor'
 const digest=createHash('sha256').update(authorization).digest('hex')
 const server=storage(root,digest,async data=>{
   if (data.home.includes('invalid')) throw Error('invalid')
   return JSON.stringify(data)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
   const url='http://127.0.0.1:'+server.address().port+'/subapi/profiles/v1/'
   const headers={authorization,'content-type':'application/json','sec-fetch-site':'same-origin'}
   const body={edition:'home',homeOnly:true,includeHome:true,home:'socks5://one.example:1080',sources:[],nodes:[]}
   const post=(path, data, method='POST')=>fetch(path,{method,headers,body:JSON.stringify(data)})
   const file=url+await (await post(url,body)).text()
   assert.equal((await fetch(file+'/edit',{method:'POST'})).status,403)
   const original=await (await post(file+'/edit',{})).json()
   headers['if-match']=original.revision
   body.home='socks5://two.example:1080'
   assert.equal((await post(file+'/preview',body)).status,200)
   assert.deepEqual(await (await fetch(file)).json(),original.input)
   assert.equal((await post(file,{...body,home:'invalid'},'PUT')).status,422)
   assert.deepEqual(await (await fetch(file)).json(),original.input)
   assert.equal((await post(file,body,'PUT')).status,200)
   assert.equal((await post(file,body,'PUT')).status,409)
   assert.equal((await (await fetch(file)).json()).home,body.home)
 } finally { server.close();rmSync(root,{recursive:true}) }
})

test('Anywhere 分离节点与路由，单家庭和混合来源都能独立导入',async()=>{
 const {anywhereSubscription}=await import('./anywhere.mjs')
 const home='socks5://test:demo@home.example:1080'
 const solo=await anywhereSubscription({home,homeOnly:true},[],null)
 assert.equal(decodeURIComponent(Buffer.from(solo,'base64').toString()),home+'#国内金域')
 const raw='socks5://third.example:1080#third'
 const combo=await anywhereSubscription({home,links:[raw]},[],null)
 assert.deepEqual(decodeURIComponent(Buffer.from(combo,'base64').toString()).split('\n'),[raw,home+'#国内金域'])
 await assert.rejects(anywhereSubscription({links:['vmess://demo']},[],null))
})

test('自设管理密码需要现有授权，更新后原密钥失效，下载仍可用', async () => {
 const root = mkdtempSync(tmpdir()+'/profiles-')
 const initial = 'Bearer ' + 'a'.repeat(43)
 const digest = createHash('sha256').update(initial).digest('hex')
 const server = storage(root,digest,async ()=>'fixture')
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
  const url='http://127.0.0.1:'+server.address().port+'/subapi/profiles/v1/'
  const post=(target,auth,data)=>fetch(target,{method:'POST',headers:{
   'content-type':'application/json','sec-fetch-site':'same-origin',authorization:auth},body:JSON.stringify(data)})
  const created=await post(url,initial,{format:'clash',edition:'work',sources:[],nodes:[],home:'socks5://home.example:1080',homeOnly:true,includeHome:true})
  assert.equal(created.status,201)
  const file=url+await created.text()
  const password='测试专用密码-2027-Alpha'
  const next='Password '+Buffer.from(password).toString('base64')
  assert.equal((await post(file+'/password','', {password})).status,403)
  assert.equal((await post(file+'/password',initial,{password:'short'})).status,400)
  assert.equal((await post(file+'/password',initial,{password})).status,200)
  assert.equal((await post(file+'/edit',initial,{})).status,403)
  assert.equal((await post(file+'/edit',next,{})).status,200)
  assert.equal(await (await fetch(file)).text(),'fixture')
 } finally {server.close();rmSync(root,{recursive:true})}
})
