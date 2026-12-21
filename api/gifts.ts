import { get, put } from '@vercel/blob'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
const prefix = 'noel-v1/'
const ttlDays = 7
const ttl = ttlDays * 86400000
const limit = 3800016
const quota = new Map<string, { since: number; n: number }>()
function allowed(ip: string) {
  const now = Date.now()
  for (const [k, v] of quota) if (now - v.since > 3600000) quota.delete(k)
  const row = quota.get(ip) ?? { since: now, n: 0 }
  if (quota.size >= 4000 && !quota.has(ip)) return false
  quota.set(ip, row)
  return ++row.n <= 12
}
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  // Only the official production site opts in on connection. Other deployments
  // require explicit configuration. A kill switch always takes precedence.
  const official =
    process.env.VERCEL_ENV === 'production' &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL === 'noelglow.vercel.app'
  const optedIn =
    process.env.STARDUST_SHARE_ENABLED === '1' ||
    (official && process.env.STARDUST_SHARE_ENABLED === undefined)
  const enabled = optedIn && !!process.env.BLOB_READ_WRITE_TOKEN
  const url = new URL(req.url || '/', 'https://localhost')
  const id = url.searchParams.get('id')
  const answer = (status: number, body: object = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  try {
    if (req.method === 'GET' && id === null) return answer(200, { enabled })
    if (!enabled) return answer(503)
    if (req.method === 'POST') {
      const origin = req.headers.origin
      if (
        !origin ||
        origin !== 'https://' + req.headers.host ||
        req.headers['content-type'] !== 'application/octet-stream'
      )
        return answer(403)
      const size = Number(req.headers['content-length'])
      if (!Number.isInteger(size) || size < 36 || size > limit) return answer(413)
      if (
        !allowed(
          String(
            req.headers['x-vercel-forwarded-for'] ||
              req.headers['x-forwarded-for'] ||
              req.socket.remoteAddress,
          ).split(',')[0],
        )
      )
        return answer(429)
      let data = req.body
      if (!Buffer.isBuffer(data)) {
        const chunks: Buffer[] = []
        let n = 0
        for await (const part of req) {
          n += part.length
          if (n > limit) return answer(413)
          chunks.push(part)
        }
        data = Buffer.concat(chunks)
      }
      if (!Buffer.isBuffer(data) || data.length !== size) return answer(400)
      const code = randomBytes(16).toString('hex')
      await put(prefix + code, data, {
        access: 'private',
        contentType: 'application/octet-stream',
        addRandomSuffix: false,
        ttlDays,
      })
      return answer(201, { id: code })
    }
    if (req.method !== 'GET' || !id || !/^[a-f0-9]{32}$/.test(id)) return answer(400)
    const result = await get(prefix + id, { access: 'private', useCache: false })
    if (!result || result.statusCode !== 200) return answer(404)
    if (Date.now() - +result.blob.uploadedAt > ttl) {
      await result.stream.cancel()
      return answer(410)
    }
    // Private Blob streams can omit Content-Length. The SDK reports zero
    // in that case, so only commit headers after reading the actual bytes.
    const data = Buffer.from(await new Response(result.stream).arrayBuffer())
    if (data.length < 36 || data.length > limit) return answer(503)
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': data.length })
    res.end(data)
  } catch {
    if (!res.headersSent) answer(503)
    else res.end()
  }
}
