import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { convert } from './convert.mjs'

export const formats = Object.freeze({clash:'yaml', quanx:'conf', loon:'conf', egern:'yaml'})

export async function render(input, request = fetch) {
  const {format, includeHome, homeOnly, sources, nodes} = input
  if (!Object.hasOwn(formats, format) || typeof includeHome !== 'boolean' ||
      (homeOnly && !includeHome) || (input.edition === 'home' && includeHome)) {
    throw Error('invalid format or home selection')
  }
  const mode = includeHome ? 'work' : 'home'
  if (format === 'clash') {
    if (input.edition !== mode) throw Error('invalid Clash edition')
    return convert(input, request)
  }
  if (input.edition !== 'work' || nodes.length || sources.length > 1) throw Error('invalid mobile input')
  const clash = await convert({...input, edition:mode}, request)
  let provider = ''
  if (sources.length) {
    const response = await request(sources[0], {redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{'User-Agent':'ClashMeta/1.19.36'}})
    if (!response.ok) throw Error('provider failed')
    provider = await response.text()
    if (provider.length > 4000000) throw Error('oversize provider')
  }
  const script = fileURLToPath(new URL('mobile.py', import.meta.url))
  return new Promise((resolve, reject) => {
    const proc = execFile('python3', ['-B', script, '/run/subconverter/geosite.dat'],
      {timeout:15000, maxBuffer:4000000}, (err, stdout) => {
        if (err || !stdout) reject(Error('render failed'))
        else resolve(stdout)
      })
    proc.stdin.on('error', reject)
    proc.stdin.end(JSON.stringify({clash, provider, format, includeHome}))
  })
}
