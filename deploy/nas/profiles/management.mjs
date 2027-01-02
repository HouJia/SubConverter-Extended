import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const valid = value => typeof value === 'string' && value.length >= 12 && value.length <= 128 &&
  !/[\s\x00-\x1f]|:\/\//.test(value) && !/^[A-Za-z0-9_-]{43}$/.test(value) && !/^[a-z]+\d+$/i.test(value)
const read = file => existsSync(file) ? readFileSync(file, 'utf8') : ''

export function management(root, digest) {
  const path = root + '/editor.password'
  const authorized = new WeakMap()
  let pending = 0
  async function check(req) {
    const header = req.headers.authorization || ''
    const state = read(path)
    if (!state) {
      const key = createHash('sha256').update(header).digest()
      if (!timingSafeEqual(key, Buffer.from(digest, 'hex'))) return false
    } else {
      if (!header.startsWith('Password ') || pending >= 2) return false
      const value = Buffer.from(header.slice(9), 'base64').toString('utf8')
      if (!valid(value)) return false
      const [salt, hash] = state.split(':')
      if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(hash)) return false
      pending++
      try {
        const key = await derive(value, salt, 32, options)
        if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || state !== read(path)) return false
      } finally { pending-- }
    }
    authorized.set(req, state)
    return true
  }
  async function change(req, file, send) {
    if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin' ||
        req.headers['content-type'] !== 'application/json' || !existsSync(file)) return send(403)
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 1024) return send(413)
      chunks.push(chunk)
    }
    let password
    try { password = JSON.parse(Buffer.concat(chunks)).password } catch { return send(400) }
    if (!valid(password)) return send(400)
    const salt = randomBytes(16).toString('hex')
    const hash = await derive(password, salt, 32, options)
    if (read(path) !== authorized.get(req)) return send(409)
    const temp = path + '.' + randomBytes(8).toString('hex')
    writeFileSync(temp, salt + ':' + hash.toString('hex'), {mode: 0o600, flag: 'wx'})
    renameSync(temp, path)
    return send(200, '{}')
  }
  return {check, change}
}
