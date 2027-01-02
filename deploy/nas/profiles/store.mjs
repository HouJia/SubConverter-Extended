import { render, formats } from './render.mjs'
const prefix = 'profile-v3\n'
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, unlinkSync, readdirSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function storage(root, digest, generate = render) {
  if (!/^[0-9a-f]{64}$/.test(digest)) throw Error('Missing publishing key')
  return createServer(async (req, res) => {
    const send = (code, data = '') => {
      res.writeHead(code, { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="profile.' + (req.url.endsWith('.conf') ? 'conf' : 'yaml') + '"' })
      res.end(data)
    }
    try {
      const match = /^\/subapi\/profiles\/v1\/([A-Za-z0-9_-]{43}\.(?:yaml|conf))?$/.exec(req.url)
      if (!match) return send(404)
      const file = match[1] && root + '/' + match[1]
      if (req.method === 'GET' && file) {
        const saved = readFileSync(file,'utf8')
        if (!saved.startsWith(prefix)) return send(200,saved)
        try { return send(200,await generate(JSON.parse(saved.slice(prefix.length)))) } catch { return send(503) }
      }
      const personal = !file && req.method === 'POST' && req.headers['x-subconverter-defaults'] === '1'
      if (personal && (req.headers['sec-fetch-site'] !== 'same-origin' ||
          req.headers['content-type'] !== 'application/json')) return send(403)
      const key = createHash('sha256').update(req.headers.authorization || '').digest()
      if (!personal && !timingSafeEqual(key, Buffer.from(digest, 'hex'))) return send(403)
      if (req.method === 'DELETE' && file) {
        unlinkSync(file)
        return send(204)
      }
      const dynamic = req.headers['content-type'] === 'application/json'
      if (req.method !== 'POST' || file || !dynamic && req.headers['content-type'] !== 'application/octet-stream') return send(405)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        if ((size += chunk.length) > 4000000) return send(413)
        chunks.push(chunk)
      }
      let body = Buffer.concat(chunks)
      if (dynamic) {
        if (personal) {
          const accounts = JSON.parse(readFileSync(root+'/accounts.json','utf8'))
          try {
            const {edition,sources,nodes,home,homeOnly=false,alias='',format='clash',includeHome=edition==='work'} = JSON.parse(body)
            if (typeof alias !== 'string' || !/^[a-z][a-z0-9_-]{1,31}$/.test(alias) ||
                !Object.hasOwn(accounts,alias)) return send(403)
            const id = alias
            const defaults = accounts[id]
            if (includeHome && !home && !defaults.home) return send(422)
            if (!Array.isArray(sources) || !Array.isArray(nodes) || typeof home !== 'string') return send(400)
            if (typeof homeOnly !== 'boolean' || homeOnly && (edition !== 'work' || sources.length || nodes.length)) return send(400)
            body = JSON.stringify({format,includeHome,edition,nodes,homeOnly,sources:homeOnly || sources.length || nodes.length ? sources : [defaults.source],
              home:includeHome ? home || defaults.home : ''})
          } catch { return send(400) }
        }
        let input
        try { input = JSON.parse(body) } catch { return send(400) }
        if (!input || !Array.isArray(input.sources) || !Array.isArray(input.nodes)) return send(400)
        input.format ??= 'clash'
        input.includeHome ??= input.edition === 'work'
        if (!Object.hasOwn(formats,input.format)) return send(400)
        if (input.format !== 'clash') {
          const accounts = JSON.parse(readFileSync(root+'/accounts.json','utf8'))
          const allowed = Object.values(accounts).some(a=>input.sources.length===1 && a.source===input.sources[0])
          if (!allowed && !input.homeOnly) return send(403)
        }
        body = JSON.stringify(input)
        try { await generate(input) } catch (e) { return send(e.code === 'ENOENT' ? 503 : 400) }
        body = prefix+body.toString()
      } else
      if (body.toString().startsWith(prefix) || !/^rules:/m.test(body.toString()) || !/^proxy-groups:/m.test(body.toString())) return send(400)
      if (readdirSync(root).filter(name=>/^[A-Za-z0-9_-]{43}\.(?:yaml|conf)$/.test(name)).length >= 100) return send(507)
      const id = randomBytes(32).toString('base64url') + '.' + (dynamic ? formats[JSON.parse(body.slice(prefix.length)).format] : 'yaml')
      const path = root + '/' + id
      writeFileSync(path + '.tmp', body, { mode: 0o600, flag: 'wx' })
      renameSync(path + '.tmp', path)
      send(201, id)
    } catch (e) {
      if (!res.headersSent) send(e.code === 'ENOENT' ? 404 : 500)
    }
  })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const key = readFileSync('/etc/subconverter/publish.sha256','utf8').trim()
  process.setgroups([])
  process.setgid(101)
  process.setuid(101)
  storage('/var/lib/subconverter/profiles', key).listen(18531, '0.0.0.0')
}
