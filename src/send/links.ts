import { gzipSync, gunzipSync, strToU8, strFromU8 } from 'fflate'
import { assets, encoded, parse, mime, type Media, type Settings } from '../studio/store'
import { locale } from '../i18n'
import originals from '../i18n/originals.json'
import { giftBody } from './address'
import { picture } from './portrait'

const max = 3800000
function base64(bytes: Uint8Array) {
  let b = ''
  for (let i = 0; i < bytes.length; i += 16384) b += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function bytes(b64: string) {
  const text = atob(b64.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(text, (c) => c.charCodeAt(0))
}
function origin() {
  return location.origin + location.pathname + '?lang=' + encodeURIComponent(locale) + '&gift=1#gift='
}
function previewJpeg(img: HTMLImageElement, size: number, q: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, size / Math.max(img.naturalHeight, img.naturalWidth))
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(img, 0, 0, canvas.width, canvas.height)
  const result = canvas.toDataURL('image/jpeg', q).split(',')[1]
  canvas.width = canvas.height = 1
  if (!result) throw Error()
  return result
}
function original(id: string) {
  return (originals as Record<string, { title: string; text: string; place?: string }>)[id]
}
export async function pack(s: Settings, cloud = false) {
  const draft = encoded(s)
  const media: Record<string, string> = {}
  draft.opened = []
  if (draft.photos.length > 100) throw Error('size')
  // Do not serialize local blob URLs, file names, EXIF, or opening history.
  let total = 0
  for (const src of new Set([s.music, ...s.gifts.map((g) => g.src)])) {
    const file = assets.get(src)
    if (file) {
      total += file.blob.size
      if (total > (cloud ? max : 46000)) throw Error('size')
      media[file.key] = base64(new Uint8Array(await file.blob.arrayBuffer()))
    }
  }
  const photos = draft.photos.map((p, i) => {
    const base = p.src === 'photos/' + p.id + '.jpg' ? original(p.id) : undefined
    const file = assets.get(s.photos[i].src)
    const title = file && file.name.replace(/\.[^.]*$/, '') === p.title ? '' : p.title
    return [
      base ? p.id : 'p' + i,
      p.src,
      base && title === base.title ? null : title,
      p.date,
      base && p.place === base.place ? null : p.place,
      base && p.text === base.text ? null : p.text,
      p.style,
      p.x,
      p.y,
    ]
  })
  const gifts = draft.gifts.map((g) => {
    const base = original(g.type)
    return [g.type, g.title === base?.title ? null : g.title, g.text === base?.text ? null : g.text, g.src]
  })
  for (const [size, q] of cloud
    ? [
        [1440, 0.86],
        [960, 0.76],
        [600, 0.68],
      ]
    : [
        [600, 0.76],
        [384, 0.62],
        [256, 0.5],
        [176, 0.45],
      ]) {
    let budget = (cloud ? max : 46000) - total
    for (const [i, p] of s.photos.entries()) {
      if (!assets.has(p.src)) continue
      const k = 'media/' + (i + 1).toString(16).padStart(24, '0') + '.jpg'
      const data = previewJpeg(await picture(p.src), size, q)
      media[k] = data
      photos[i][1] = k
      budget -= data.length * 0.75
      if (budget < 0) break
    }
    if (budget < 0) continue
    const raw = strToU8(JSON.stringify([1, s.name, s.blessing, photos, gifts, draft.music, media]))
    if (raw.length > 6100000) continue
    const compressed = gzipSync(raw, { level: 4 })
    if (compressed.length <= (cloud ? max : 46000)) return new Uint8Array(compressed)
  }
  throw Error('size')
}
// fflate inflates gzip without checking its trailer. Reject truncated/corrupt chat links.
const crcTable = Uint32Array.from({ length: 256 }, (_, v) => {
  for (let i = 0; i < 8; i++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  return v
})
export function unpack(data: Uint8Array) {
  if (data.length < 20 || data.length > max) throw Error()
  const length = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(data.length - 4, true)
  if (!length || length > 6100000) throw Error()
  const raw = gunzipSync(data, { out: new Uint8Array(length) })
  if (raw.length !== length) throw Error()
  let crc = 0xffffffff
  for (const byte of raw) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8)
  if (
    ~crc >>> 0 !==
    new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(data.length - 8, true)
  )
    throw Error()
  const [version, name, blessing, rows, items, music, payload] = JSON.parse(strFromU8(raw))
  if (
    version !== 1 ||
    !Array.isArray(rows) ||
    rows.length > 100 ||
    !Array.isArray(items) ||
    items.length !== 5
  )
    throw Error()
  const blobs = new Map<string, Media>()
  for (const [key, value] of Object.entries(payload)) {
    if (
      !/^media\/[a-f0-9]{24}\.[a-z0-9]+$/.test(key) ||
      !mime(key) ||
      typeof value !== 'string' ||
      blobs.size >= 106
    )
      throw Error()
    const content = bytes(value)
    if (
      mime(key).startsWith('image/') &&
      (mime(key) !== 'image/jpeg' || content[0] !== 255 || content[1] !== 216)
    )
      throw Error()
    blobs.set(key, { key, name: key, blob: new Blob([content], { type: mime(key) }) })
  }
  const photos = rows.map(([id, src, title, date, place, text, style, x, y]) => {
    const base = original(id)
    return {
      id,
      src,
      title: title ?? base?.title,
      date,
      place: place ?? base?.place,
      text: text ?? base?.text,
      style,
      x,
      y,
    }
  })
  const gifts = items.map(([type, title, text, src]) => ({
    type,
    src,
    title: title ?? original(type)?.title,
    text: text ?? original(type)?.text,
  }))
  return parse({ name, blessing, music, photos, gifts, opened: [] }, blobs)
}
export async function available() {
  if (!import.meta.env?.VITE_GIFTS_API || !globalThis.crypto?.subtle) return false
  return fetch('/api/gifts', {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout?.(3500),
  })
    .then(
      async (res) =>
        res.ok &&
        res.headers.get('content-type')?.includes('application/json') &&
        (await res.json()).enabled === true,
    )
    .catch(() => false)
}
export async function makeLink(s: Settings, cloud: boolean, signal: AbortSignal) {
  const data = await pack(s, cloud)
  if (!cloud) return origin() + 'a.' + base64(data)
  signal.throwIfAborted()
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)
  const upload = await fetch('/api/gifts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: cipher,
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (!upload.ok) throw Error()
  const { id } = await upload.json()
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error()
  return (
    origin() +
    'b.' +
    id +
    '.' +
    base64(iv) +
    '.' +
    base64(new Uint8Array(await crypto.subtle.exportKey('raw', key)))
  )
}
export class GiftProblem extends Error {
  constructor(public reason: 'expired' | 'network' | 'invalid' | 'missing' | 'unsupported') {
    super(reason)
  }
}

export async function receive(hash: string) {
  let body: string
  try {
    body = giftBody(hash)
    if (/^a\.[\w-]+$/.test(body)) return unpack(bytes(body.slice(2)))
    if (!/^b\.[a-f0-9]{32}\.[\w-]{16}\.[\w-]{43}$/.test(body)) throw Error()
  } catch {
    throw new GiftProblem('invalid')
  }
  if (!globalThis.crypto?.subtle) throw new GiftProblem('unsupported')
  const [, id, nonce, secret] = body.split('.')
  let cipher: ArrayBuffer
  try {
    const res = await fetch('/api/gifts?id=' + id, {
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout?.(15000),
    })
    if (res.status === 410) throw new GiftProblem('expired')
    if (res.status === 404) throw new GiftProblem('missing')
    if (
      !res.ok ||
      Number(res.headers.get('content-length')) > max + 16 ||
      res.headers.get('content-type')?.includes('text/html')
    )
      throw new GiftProblem('network')
    cipher = await res.arrayBuffer()
    if (cipher.byteLength > max + 16) throw new GiftProblem('network')
  } catch (e) {
    if (e instanceof GiftProblem) throw e
    throw new GiftProblem('network')
  }
  try {
    const key = await crypto.subtle.importKey('raw', bytes(secret), 'AES-GCM', false, ['decrypt'])
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(nonce) }, key, cipher)
    return unpack(new Uint8Array(data))
  } catch {
    throw new GiftProblem('invalid')
  }
}

// Only offered as a separate, explicitly labelled option. Never silently
// substitute a text-only URL for an interactive gift with personal files.
export function withoutUploads(s: Settings): Settings {
  return {
    ...s,
    music: assets.has(s.music) ? '' : s.music,
    photos: s.photos.filter((p) => !assets.has(p.src)),
    gifts: s.gifts.map((g) => (assets.has(g.src) ? { ...g, type: 'letter', src: '' } : g)),
    opened: [],
  }
}
