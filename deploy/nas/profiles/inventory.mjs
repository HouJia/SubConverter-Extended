const B = 'REJECT'
const US = '地区 · 美国节点'
const OTHER = '地区 · 其它国家'
const excluded = /海外用户专用|原生|isp|国内金域/i
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const countryNames = new Intl.DisplayNames('zh-CN', {type:'region', fallback:'none'})
const english = new Intl.DisplayNames('en', {type:'region', fallback:'none'})
const regions = new Map()
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  for (const d of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const code = c + d
    const zh = {HK:'香港', TW:'台湾', MO:'澳门'}[code] || countryNames.of(code)
    if (!zh || !/^[\p{Script=Han}]+$/u.test(zh)) continue
    const flag = String.fromCodePoint(127397+c.charCodeAt(0),127397+d.charCodeAt(0))
    regions.set(code, {zh, flag, en:english.of(code)})
  }
}

function country(name) {
  const tag = name.match(/(?:^|[\s_\-()[\]·])([A-Z]{2})(?=$|[\s_\-()[\]·0-9])/i)?.[1]?.toUpperCase()
  for (const [code, {flag}] of regions) if (name.includes(flag)) return code
  for (const [code, {zh, en}] of regions) {
    if (name.includes(zh) ||
        (en?.length > 3 && name.toLowerCase().includes(en.toLowerCase()))) return code
  }
  if (/美国|洛杉矶|\bUSA\b|Los Angeles/i.test(name)) return 'US'
  return regions.has(tag) ? tag : undefined
}

export function countryGroups(names) {
  const byCountry = new Map()
  for (const name of new Set(names)) {
    if (excluded.test(name)) continue
    const code = country(name)
    if (!code) continue
    if (!byCountry.has(code)) byCountry.set(code, [])
    byCountry.get(code).push(name)
  }
  const groups = []
  const singles = []
  for (const [code, members] of byCountry) {
    if (members.length === 1) singles.push(...members)
    else groups.push({name:'地区 · '+regions.get(code).zh+'节点', members})
  }
  if (singles.length) groups.push({name:OTHER, members:singles})
  const us = byCountry.get('US') ?? []
  const preferred = us.length > 1 ? US : us[0] || B
  const output = groups.map(({name, members}) => ({
    name, filter: '^(?:' + members.map(escape).join('|') + ')$'
  }))
  return {preferred, regions: output, members: [...byCountry.values()].flat()}
}
