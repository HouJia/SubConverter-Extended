import {readFileSync} from 'node:fs'

function registeredProviders() {
  try {
    return JSON.parse(readFileSync('/run/subconverter/inventory.json', 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

// The saved recipe only selects inputs. SubConverter returns the final YAML.
export async function convert({edition, home, sources, nodes, homeOnly = false}, request = fetch, inventory = registeredProviders()) {
  if (!['work','home'].includes(edition) || (edition==='work') !== Boolean(home) ||
      !Array.isArray(sources) || !Array.isArray(nodes) || sources.length > 20 ||
      nodes.length > 200 || typeof homeOnly !== 'boolean' ||
      (homeOnly && (edition !== 'work' || sources.length || nodes.length)) ||
      (!homeOnly && !sources.length && !nodes.length)) throw Error('invalid profile')
  const inputs = []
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
  if (home) {
    const url = new URL(home)
    if (url.protocol!=='socks5:' || !url.hostname || !Number(url.port) || url.search ||
        url.hash || (url.pathname && url.pathname!=='/') || /[|\s]/.test(home))
      throw Error('invalid home')
    inputs.push('socks://'+url.href.slice('socks5://'.length).replace(/\/$/,'')+'#'+encodeURIComponent('国内金域'))
  }
  const params = new URLSearchParams({target:'clash',url:inputs.join('|'),
    config:'config/houjia.local-template.ini',expand:'false',list:'false'})
  const response = await request('http://127.0.0.1:25500/sub?'+params,{
    headers:{'User-Agent':'ClashMeta/1.19.36'},redirect:'error', signal:AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('conversion failed')
  const result = await response.text()
  if (!/^proxy-groups:/m.test(result) || !/^rules:/m.test(result)) throw Error('invalid response')
  return result
}
