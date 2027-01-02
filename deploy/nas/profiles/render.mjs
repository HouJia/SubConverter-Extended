import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { convert, registeredProviders } from './convert.mjs'
import { anywhereSubscription } from './anywhere.mjs'
import { countryGroups } from './inventory.mjs'

export const formats = Object.freeze({clash:'yaml', quanx:'conf', loon:'conf', egern:'yaml', shadowrocket:'conf', anywhere:'conf', singbox:'json', xray:'json'})

async function python(script, value) {
  const path = fileURLToPath(new URL(script, import.meta.url))
  return new Promise((resolve, reject) => {
    const proc = execFile('python3', ['-B', path, '/run/subconverter/geosite.dat'],
      {timeout:15000, maxBuffer:8000000}, (err, stdout) => {
        if (err || !stdout) reject(Error('render failed'))
        else resolve(stdout)
      })
    proc.stdin.on('error', reject)
    proc.stdin.end(JSON.stringify(value))
  })
}

export async function render(input, request = fetch) {
  const {format, includeHome, homeOnly, sources, nodes, links = []} = input
  if (!Object.hasOwn(formats, format) || typeof includeHome !== 'boolean' ||
      Boolean(input.home) !== includeHome || (homeOnly && !includeHome) ||
      !Array.isArray(sources) || sources.length > 20 || new Set(sources).size !== sources.length) {
    throw Error('invalid profile')
  }
  if (!Array.isArray(nodes) || !Array.isArray(links) || (input.labels && !Array.isArray(input.labels)))
    throw Error('invalid inputs')
  const inventory = registeredProviders()
  const raw = []
  const labels = input.labels || []
  if (labels.length && labels.length !== sources.length) throw Error('invalid source labels')
  const used = new Set()
  for (const [index,source] of sources.entries()) {
    const label = labels[index] || inventory[source]?.label
    if (!label || used.has(label)) throw Error('missing or duplicate label')
    if (!/^[\p{L}\p{N} ·_-]{1,48}$/u.test(label)) throw Error('invalid label')
    used.add(label)
    const url = new URL(source)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || /[|\s]/.test(source)) throw Error('invalid source')
    inventory[source] = {label}
  }
  for (const source of sources) {
    if (!inventory[source]?.label) throw Error('unknown source')
    const response = await request(source, {redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{'User-Agent':'ClashMeta/1.19.36', 'Cache-Control':'no-cache'}})
    if (!response.ok) throw Error('provider failed')
    const body = await response.text()
    if (body.length > 4000000) throw Error('oversize provider')
    raw.push(body)
  }
  const current = raw.length ? JSON.parse(await python('inspect_sources.py',raw)) : null
  const snapshot = current ? {...countryGroups(current.names), endpoints:current.endpoints} : null
  if (format === 'anywhere') {
    return anywhereSubscription(input, [...nodes,...(current?.nodes || [])], request)
  }
  if (format === 'shadowrocket') {
    if (input.home || links.some(link=>/^socks5?:/i.test(link)) ||
        [...nodes,...(current?.nodes || [])].some(node=>node.type==='socks5')) throw Error('unsupported SOCKS export')
    const proxies = raw.length ? current.nodes : []
    return convert({...input, sources:[], nodes:[...nodes,...proxies]},request,{},null,format)
  }
  const clash = await convert(input,request,inventory,snapshot)
  if (format === 'clash') {
    if (links.length || snapshot) {
      const checks = await python('verify_output.py', {clash, snapshot, expected: links.length+nodes.length+Number(includeHome),
        providers:sources.map(source=>inventory[source].label)})
      if (checks.trim() !== 'ok') throw Error('incomplete profile')
    }
    return clash
  }
  if (['quanx', 'loon', 'egern'].includes(format)) {
    return python('mobile.py', {clash, providerNodes:current?.nodes || [], format, includeHome})
  }
  if (nodes.length || links.length || sources.length > 1) throw Error('unsupported native node combination')
  return python('mobile.py',{clash, provider:raw[0] || '', format, includeHome})
}
