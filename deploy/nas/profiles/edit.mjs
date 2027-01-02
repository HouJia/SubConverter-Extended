import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'

const version = raw => createHash('sha256').update(raw).digest('hex')

export async function edit(req, file, prefix, generate, send) {
  if (req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json')
    return send(403)
  const raw = readFileSync(file,'utf8')
  if (!raw.startsWith(prefix)) return send(409)
  const previous = JSON.parse(raw.slice(prefix.length))
  const revision = version(raw)
  if (req.method === 'POST' && req.url.endsWith('/edit'))
    return send(200,JSON.stringify({revision,input:previous}))
  if (!(req.method === 'POST' && req.url.endsWith('/preview')) &&
      !(req.method === 'PUT' && /\.(yaml|conf|json)$/.test(req.url)))
    return send(405)
  if (req.headers['if-match'] !== revision) return send(409)
  let body = ''
  req.setEncoding('utf8')
  for await (const part of req) {
    body += part
    if (body.length > 4000000) return send(413)
  }
  let next, output
  try {
    const {sources, home, edition, homeOnly, links = [], labels = []} = JSON.parse(body)
    if (!Array.isArray(sources) || !Array.isArray(links) || !Array.isArray(labels) ||
        typeof home !== 'string' || typeof homeOnly !== 'boolean') return send(400)
    next = {format:previous.format, sources, home, edition, homeOnly, links, labels,
      includeHome:Boolean(home), nodes:previous.nodes}
    output = await generate(next)
  } catch { return send(422) }
  if (readFileSync(file,'utf8') !== raw) return send(409)
  const result = {bytes: Buffer.byteLength(output), sources:next.sources.length,
    home:next.includeHome, version:next.edition}
  if (next.format === 'clash') {
    result.groups = Array.from(output.matchAll(/地区 · [^,}'"\n]+?节点/g), m=>m[0])
    result.groups = [...new Set(result.groups)]
  }
  if (req.method === 'POST') return send(200,JSON.stringify(result))
  const id = file+'.'+randomBytes(8).toString('hex')
  const nextRaw = prefix+JSON.stringify(next)
  writeFileSync(id,nextRaw,{flag:'wx',mode:0o600})
  try {
    writeFileSync(file+'.previous',raw,{mode:0o600})
    renameSync(id,file)
  } catch (e) {
    unlinkSync(id)
    throw e
  }
  return send(200,JSON.stringify({...result,revision:version(nextRaw)}))
}
