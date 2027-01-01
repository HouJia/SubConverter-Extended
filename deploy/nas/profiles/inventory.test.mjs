import {test} from 'node:test'
import assert from 'node:assert/strict'
import {countryGroups} from './inventory.mjs'

test('多节点独立聚合，单节点共用其它国家，排除特殊线路', () => {
  const {preferred, regions} = countryGroups(['美国-1','美国-2','美国-2','🇯🇵 Tokyo','日本 2',
    '香港 1','台湾 2','澳大利亚','美国-ISP','国内金域'])
  assert.equal(preferred,'地区 · 美国节点')
  assert.deepEqual(regions.map(g=>g.name),['地区 · 美国节点','地区 · 日本节点','地区 · 其它国家'])
  assert.equal(regions[2].filter,'^(?:香港 1|台湾 2|澳大利亚)$')
})
test('单一美国节点直选，缺少美国拒绝，名称按字面量匹配', () => {
  const result=countryGroups(['美国 (1)+','英国'])
  assert.equal(result.preferred,'美国 (1)+')
  assert.ok(new RegExp(result.regions[0].filter).test(result.preferred))
  assert.deepEqual(countryGroups(['unknown']),{preferred:'REJECT',regions:[],members:[]})
})

test('已登记节点源使用原生名称，未知来源不套用，拒绝分隔符', async () => {
  const {convert} = await import('./convert.mjs')
  const source='https://example.org/sub'
  const other='https://example.org/other'
  const input={edition:'home',home:'',nodes:[],sources:[source,other]}
  const request=async url=>{
    assert.equal(new URL(url).searchParams.get('url'),'provider:订阅 · 示例节点,'+source+'|'+other)
    return new Response('proxy-groups: []\nrules: []')
  }
  await convert(input,request,{[source]:{label:'订阅 · 示例节点'}})
  await assert.rejects(convert(input,request,{[source]:{label:'one,two'}}))
})

test('精简版将国内金域编码为一个 SOCKS5 节点', async () => {
  const {convert} = await import('./convert.mjs')
  const source = 'https://example.org/sub'
  const input = {edition:'work', home:'socks5://home.example:1080', sources:[source], nodes:[]}
  const request = async url => {
    const entries = new URL(url).searchParams.get('url').split('|')
    assert.equal(entries.length, 2)
    assert.equal(decodeURIComponent(entries[1]), 'socks://home.example:1080#国内金域')
    return new Response('proxy-groups: []\nrules: []')
  }
  await convert(input, request, {})
  const only={...input,homeOnly:true,sources:[]}
  await convert(only,async url=>{
    assert.equal(decodeURIComponent(new URL(url).searchParams.get('url')), 'socks://home.example:1080#国内金域')
    return new Response('proxy-groups: []\nrules: []')
  },{})
  await assert.rejects(convert({...only,homeOnly:false},request,{}))
  await assert.rejects(convert({...only,sources:[source]},request,{}))
  await assert.rejects(convert({...only,home:''},request,{}))
})
