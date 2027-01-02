import {readFileSync} from 'node:fs'

export function registeredProviders() {
  try {
    return JSON.parse(readFileSync('/run/subconverter/inventory.json', 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

// The saved recipe only selects inputs. SubConverter returns the final YAML.
export async function convert({edition, home, sources, nodes, homeOnly = false, links = []}, request = fetch, inventory = registeredProviders(), snapshot = null, target = 'clash') {
  if (!['work','home'].includes(edition) ||
      !Array.isArray(links) || links.length > 200 || !Array.isArray(sources) || !Array.isArray(nodes) || sources.length > 20 ||
      nodes.length > 200 || typeof homeOnly !== 'boolean' ||
      (homeOnly && (!home || sources.length || nodes.length || links.length)) ||
      (!homeOnly && !sources.length && !nodes.length && !links.length)) throw Error('invalid profile')
  const inputs = []
  if (sources.length && snapshot) {
    for (const source of sources) {
      if (!inventory[source]?.label) throw Error('unregistered source')
    }
  }
  for (const source of new Set(sources)) {
    const url = new URL(source)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash ||
        /[|\s\x00-\x1f]/.test(source)) throw Error('invalid source')
    const label = inventory[source]?.label
    if (label && (typeof label !== 'string' || !/^[\p{L}\p{N} ·_-]{1,48}$/u.test(label)))
      throw Error('invalid provider label')
    inputs.push(label ? 'provider:' + label + ',' + source : source)
  }
  if (nodes.length) {
    for (const node of nodes) {
      if (!node.name || !node.server || !Number.isInteger(node.port) || node.port < 1 ||
          node.port > 65535 || node.name==='国内金域' || node['dialer-proxy'] ||
          node['routing-mark'] || node['interface-name'] ||
          !/^(ss|ssr|vmess|vless|trojan|hysteria2?|tuic|anytls|socks5|http|snell|wireguard)$/.test(node.type))
        throw Error('invalid node')
    }
    const data = Buffer.from(JSON.stringify({proxies:nodes})).toString('base64')
    inputs.push('data:application/yaml;base64,'+data)
  }
  for (const link of links) {
    if (!/^(?:ss|ssr|vmess|vless|trojan|hysteria2|hy2|tuic|anytls|socks5?):\/\/[^|\s]+$/i.test(link)) throw Error('invalid link')
    if (/^socks5?:/i.test(link)) {
      const url = new URL(link)
      if (!url.hostname || !Number(url.port) || url.search || (url.pathname && url.pathname !== '/') ||
          decodeURIComponent(url.hash.slice(1)) === '国内金域') throw Error('invalid SOCKS node')
      inputs.push(link.replace(/^socks5?:/i,'socks:'))
    } else inputs.push(link)
  }
  if (home) {
    const url = new URL(home)
    if (url.protocol!=='socks5:' || !url.hostname || !Number(url.port) || url.search ||
        url.hash || (url.pathname && url.pathname!=='/') || /[|\s]/.test(home))
      throw Error('invalid home')
    inputs.push('socks://'+url.href.slice('socks5://'.length).replace(/\/$/,'')+'#'+encodeURIComponent('国内金域'))
  }
  const params = new URLSearchParams({target,url:inputs.join('|'),
    config:'config/houjia.local-template.ini',expand:'false',list:'false'})
  const headers = {'User-Agent':'ClashMeta/1.19.36', 'X-Profile-Edition':edition}
  if (snapshot) {
    headers['X-Profile-Inventory'] = Buffer.from(JSON.stringify(snapshot)).toString('base64')
    if (headers['X-Profile-Inventory'].length > 32768) throw Error('inventory too large')
  }
  const response = await request('http://127.0.0.1:25500/sub?'+params,{
    headers,redirect:'error', signal:AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('conversion failed')
  const result = await response.text()
  if (target === 'shadowrocket' && result.trim()) return result
  if (!/^proxy-groups:/m.test(result) || !/^rules:/m.test(result)) throw Error('invalid response')
  return result
}
