import { createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const valid = value => typeof value === 'string' && value.length >= 12 && value.length <= 128 &&
  !/[\s\x00-\x1f]|:\/\//.test(value) && !/^[A-Za-z0-9_-]{43}$/.test(value) && !/^[a-z]+\d+$/i.test(value)
const read = file => existsSync(file) ? readFileSync(file, 'utf8') : ''

export function management(root, digest) {
  const path = root + '/editor.password'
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
    return true
  }
  return {check}
}
