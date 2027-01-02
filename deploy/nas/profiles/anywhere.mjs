import { convert } from './convert.mjs'

// Anywhere imports share links separately from its .arrs routing files.
export async function anywhereSubscription(input, nodes, request) {
  const lines = []
  const supported = /^(vless|hysteria2|hy2|trojan|anytls|ss|socks5?):\/\/[^\s|]+$/i
  for (const link of input.links || []) {
    if (!supported.test(link)) throw Error('unsupported Anywhere node')
    lines.push(link)
  }
  const convertible = []
  for (const node of nodes) {
    if (node.type === 'socks5') {
      const address = new URL('socks5://' + node.server + ':' + node.port)
      if (node.username) address.username = node.username
      if (node.password) address.password = node.password
      address.hash = encodeURIComponent(node.name)
      lines.push(address.href)
    } else convertible.push(node)
  }
  if (convertible.length) {
    const list = await convert({...input, home:'', homeOnly:false, sources:[],
      links:[], nodes:convertible},request,{},null,'shadowrocket')
    const encoded = Buffer.from(list.trim(),'base64').toString('utf8').trim().split(/\r?\n/)
    if (encoded.length !== convertible.length || !encoded.every(line=>supported.test(line)))
      throw Error('incomplete Anywhere list')
    lines.push(...encoded)
  }
  if (input.home) {
    const url = new URL(input.home)
    if (url.protocol !== 'socks5:' || !url.hostname || !Number(url.port) || url.hash ||
        url.search || (url.pathname && url.pathname !== '/')) throw Error('invalid home')
    lines.push(url.href + '#' + encodeURIComponent('国内金域'))
  }
  if (!lines.length || (input.homeOnly && lines.length !== 1)) throw Error('invalid Anywhere list')
  return Buffer.from(lines.join('\n')).toString('base64')
}
