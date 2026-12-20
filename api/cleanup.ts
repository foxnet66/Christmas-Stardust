import { del, list } from '@vercel/blob'
import type { IncomingMessage, ServerResponse } from 'node:http'
const prefix = 'noel-v1/'
const ttl = 7 * 86400000
export default async function cleanup(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  const answer = (status: number, body: object = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'GET') return answer(405)
  try {
    if (!process.env.CRON_SECRET || req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET)
      return answer(403)
    if (!process.env.BLOB_READ_WRITE_TOKEN) return answer(200, { removed: 0 })
    let cursor: string | undefined,
      removed = 0
    do {
      const batch = await list({ prefix, cursor, limit: 250 })
      const expired = batch.blobs.filter((b) => +b.uploadedAt < Date.now() - ttl).map((b) => b.url)
      if (expired.length) await del(expired)
      removed += expired.length
      cursor = batch.hasMore ? batch.cursor : undefined
    } while (cursor)
    return answer(200, { removed })
  } catch {
    return answer(503)
  }
}
