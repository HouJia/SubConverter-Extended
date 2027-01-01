import {test} from 'node:test'
import assert from 'node:assert/strict'
import {countryGroups} from './inventory.mjs'

test('多节点独立聚合，单节点共用其它国家，排除特殊线路', () => {
  const {preferred, regions} = countryGroups(['美国-1','美国-2','美国-2','🇯🇵 Tokyo','日本 2',
    '香港 1','台湾 2','澳大利亚','美国-ISP','旁路由'])
  assert.equal(preferred,'地区 · 美国节点')
  assert.deepEqual(regions.map(g=>g.name),['地区 · 美国节点','地区 · 日本节点','地区 · 其它国家'])
  assert.equal(regions[2].filter,'^(?:香港 1|台湾 2|澳大利亚)$')
})
test('单一美国节点直选，缺少美国回退 B，名称按字面量匹配', () => {
  const result=countryGroups(['美国 (1)+','英国'])
  assert.equal(result.preferred,'美国 (1)+')
  assert.ok(new RegExp(result.regions[0].filter).test(result.preferred))
  assert.deepEqual(countryGroups(['unknown']),{preferred:'底座 · 代理出口',regions:[]})
})
