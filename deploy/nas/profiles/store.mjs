import { convert } from './convert.mjs'
const prefix = 'profile-v2\n'
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto'
import { readFileSync, writeFileSync, unlinkSync, readdirSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function storage(root, digest, generate = convert) {
  if (!/^[0-9a-f]{64}$/.test(digest)) throw Error('Missing publishing key')
  return createServer(async (req, res) => {
    const send = (code, data = '') => {
      res.writeHead(code, { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="terminal.yaml"' })
      res.end(data)
    }
    try {
      const match = /^\/(?:subw\/)?profiles\/v1\/([A-Za-z0-9_-]{43}\.yaml)?$/.exec(req.url)
      if (!match) return send(404)
      const file = match[1] && root + '/' + match[1]
      if (req.method === 'GET' && file) {
        const saved = readFileSync(file,'utf8')
        if (!saved.startsWith(prefix)) return send(200,saved)
        try { return send(200,await generate(JSON.parse(saved.slice(prefix.length)))) } catch { return send(503) }
      }
      const personal = !file && req.method === 'POST' && req.headers['x-subweb-defaults'] === '1'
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
            const {edition,sources,nodes,home,homeOnly=false,alias=''} = JSON.parse(body)
            if (typeof alias !== 'string' || !/^[a-z][a-z0-9_-]{1,31}$/.test(alias) ||
                !Object.hasOwn(accounts,alias)) return send(403)
            const id = alias
            const defaults = accounts[id]
            if (edition==='work' && !home && !defaults.home) return send(422)
            if (!Array.isArray(sources) || !Array.isArray(nodes) || typeof home !== 'string') return send(400)
            if (typeof homeOnly !== 'boolean' || homeOnly && (edition !== 'work' || sources.length || nodes.length)) return send(400)
            body = JSON.stringify({edition,nodes,homeOnly,sources:homeOnly || sources.length || nodes.length ? sources : [defaults.source],
              home:edition === 'work' ? home || defaults.home : ''})
          } catch { return send(400) }
        }
        try { await generate(JSON.parse(body)) } catch (e) { return send(e.code === 'ENOENT' ? 503 : 400) }
        body = prefix+body.toString()
      } else
      if (body.toString().startsWith(prefix) || !/^rules:/m.test(body.toString()) || !/^proxy-groups:/m.test(body.toString())) return send(400)
      if (readdirSync(root).filter(name=>/^[A-Za-z0-9_-]{43}\.yaml$/.test(name)).length >= 100) return send(507)
      const id = randomBytes(32).toString('base64url') + '.yaml'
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
  const key = readFileSync('/etc/subweb/publish.sha256','utf8').trim()
  process.setgroups([])
  process.setgid(101)
  process.setuid(101)
  storage('/var/lib/subweb', key).listen(18531, '0.0.0.0')
}
