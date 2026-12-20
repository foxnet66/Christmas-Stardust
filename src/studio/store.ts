import { tr } from '../i18n'
export type Photo = {
  id: string
  src: string
  title: string
  date: string
  place: string
  text: string
  style: number
  x: number
  y: number
}
export const giftTypes = ['tea', 'dinner', 'travel', 'movie', 'letter', 'audio', 'video', 'wish'] as const
export type Gift = { type: (typeof giftTypes)[number]; title: string; text: string; src: string }
export type Settings = {
  photos: Photo[]
  gifts: Gift[]
  name: string
  blessing: string
  music: string
  opened: number[]
}

export const ref = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
const mediaTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  aac: 'audio/aac',
  flac: 'audio/flac',
  weba: 'audio/webm',
  opus: 'audio/ogg',
  caf: 'audio/x-caf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
}
export function mime(path: string) {
  const ext = path.toLowerCase().split('.').pop()!
  return Object.hasOwn(mediaTypes, ext) ? mediaTypes[ext] : ''
}
const root = () => new URL(import.meta.env?.BASE_URL ?? './', document.baseURI)
export function publicPath(path: string) {
  const base = root()
  const url = new URL(path, base)
  if (
    url.origin !== base.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(base.pathname)
  )
    throw Error(tr('仅支持本站素材'))
  const local = decodeURIComponent(url.pathname.substring(base.pathname.length))
  if (!/^(photos|gifts)\//.test(local) || /[\\%?#]|(^|\/)\.\.?(\/|$)/.test(local) || !mime(local))
    throw Error(tr('请检查素材路径'))
  return local
}
export function filename(path: string) {
  const url = assets.get(path)?.name
  return url || (path ? decodeURIComponent(path.split('/').pop() || '') : '')
}

export type Media = { key: string; blob: Blob; name: string }
export const assets = new Map<string, Media>()
export function attach(blob: Blob, name: string, key?: string) {
  const type = blob.type
    .toLowerCase()
    .split(';')[0]
    .replace('audio/x-wav', 'audio/wav')
    .replace('audio/x-m4a', 'audio/mp4')
  const ext =
    Object.entries(mediaTypes).find((e) => e[1] === type)?.[0] ||
    (mime(name) ? name.split('.').pop()?.toLowerCase() : null)
  if (!ext || !blob.size || type === 'image/svg+xml') throw Error(tr('无法使用这个文件格式'))
  const source = URL.createObjectURL(
    blob.type === mediaTypes[ext] ? blob : blob.slice(0, blob.size, mediaTypes[ext]),
  )
  assets.set(source, { key: key || 'media/' + ref() + '.' + ext, blob, name })
  return source
}
export function paths(s: Settings) {
  return [...s.photos.map((p) => p.src), ...s.gifts.map((g) => g.src), s.music].filter(Boolean)
}
export function releaseUrl(src: string) {
  if (assets.delete(src)) URL.revokeObjectURL(src)
}
export function releaseSettings(data: Settings) {
  paths(data).forEach(releaseUrl)
  if (ram === data) ram = undefined
}
export function mapped(s: Settings, convert: (path: string) => string): Settings {
  return {
    name: s.name,
    blessing: s.blessing,
    opened: s.opened.slice(),
    music: s.music ? convert(s.music) : '',
    photos: s.photos.map((p) => ({ ...p, src: convert(p.src) })),
    gifts: s.gifts.map((g) => ({ ...g, src: g.src ? convert(g.src) : '' })),
  }
}
export const encoded = (s: Settings) => mapped(s, (path) => assets.get(path)?.key || publicPath(path))

const sourceId = () => 'ChristmasStardust.v2.' + root().pathname
let ram: Settings | undefined
let connection: Promise<IDBDatabase> | undefined
function connect() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const db = indexedDB.open(sourceId(), 1)
    db.onupgradeneeded = () => db.result.createObjectStore('studio')
    db.onsuccess = () => {
      db.result.onversionchange = () => {
        db.result.close()
        connection = undefined
      }
      resolve(db.result)
    }
    db.onerror = () => reject(db.error || Error('IndexedDB unavailable'))
    db.onblocked = () => reject(Error(tr('数据库暂时被占用')))
  }))
}
export async function transact(write: boolean, op: (store: IDBObjectStore) => void) {
  const db = await connect()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('studio', write ? 'readwrite' : 'readonly')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || Error(tr('写入中断')))
    try {
      op(tx.objectStore('studio'))
    } catch (e) {
      tx.abort()
      reject(e)
    }
  })
}
const indexOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 5
const openedList = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.filter(indexOk))] : [])
export async function markOpened(index: number) {
  if (!indexOk(index)) return
  if (ram && !ram.opened.includes(index)) ram.opened.push(index)
  try {
    await transact(true, (store) => {
      const a = store.get('opened')
      a.onsuccess = () => store.put([...new Set([...openedList(a.result), index])], 'opened')
    })
  } catch {
    /* Keep the session playable when browser storage is unavailable. */
  }
}
export async function persist(s: Settings) {
  const data = encoded(s)
  const blobs = new Map<string, Media>()
  for (const p of paths(s)) {
    const media = assets.get(p)
    if (media) blobs.set(media.key, media)
  }
  await transact(true, (store) => {
    store.put({ data, blobs }, 'collection')
    store.put(s.opened.slice(), 'opened')
  })
  ram = s
}
export function sessionOnly(s: Settings) {
  ram = s
}
type RecordLike = Record<string, unknown>
const object = (v: unknown): RecordLike =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as RecordLike) : {}
const str = (v: unknown, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '')
const fraction = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d)

// Restrict media to validated packages, files chosen on this device or the two
// local static directories. Never trust a blob URL (or any remote URL) in JSON.
export function parse(raw: unknown, blobs: Map<string, Media> = new Map(), trustedPublic = false): Settings {
  const base = object(raw)
  if (!Array.isArray(base.photos) || !Array.isArray(base.gifts) || base.gifts.length !== 5)
    throw Error(tr('需要照片数组和五份礼物'))
  const cache = new Map<string, string>()
  const ids = new Set<string>()
  const path = (v: unknown, kind: 'image' | 'video' | 'audio') => {
    let key = str(v, 1024)
    if (!key) throw Error(tr('缺少素材文件'))
    if (!mime(key).startsWith(kind + '/')) throw Error(tr('素材类型与用途不符'))
    if (trustedPublic && !key.startsWith('photos/') && !key.startsWith('gifts/'))
      key = (kind === 'image' ? 'photos/' : 'gifts/') + key.replace(/^\.\//, '')
    if (key.startsWith('media/')) {
      const media = blobs.get(key)
      if (!media) throw Error(tr('未找到本地素材，请导入完整素材包'))
      if (!cache.has(key)) cache.set(key, attach(media.blob, media.name, key))
      return cache.get(key)!
    }
    if (!/^(photos|gifts)\//.test(key)) throw Error(tr('请使用本站的素材文件'))
    return new URL(publicPath(key), root()).href
  }
  try {
    const photos: Photo[] = []
    for (const item of base.photos) {
      const p = object(item)
      let src: string
      try {
        src = path(p.src || p.file, 'image')
      } catch (e) {
        if (!trustedPublic) throw e
        continue
      }
      const id = str(p.id, 80) || ref()
      const unique = ids.has(id) ? ref() : id
      ids.add(unique)
      photos.push({
        id: unique,
        src,
        title: str(p.title, 120),
        date: str(p.date, 32),
        place: str(p.place, 120),
        text: str(p.text, 5000),
        style: indexOk(p.style) ? p.style : 0,
        x: fraction(p.x, 0.5),
        y: fraction(p.y, 0.38),
      })
    }
    const gifts: Gift[] = base.gifts.map((item: unknown) => {
      const g = object(item)
      const type = g.type as Gift['type']
      if (!giftTypes.includes(type)) throw Error(tr('无法识别礼物类型'))
      const src = (type === 'audio' || type === 'video') && g.src ? path(g.src, type) : ''
      return { type, title: str(g.title, 120), text: str(g.text, 100000), src }
    })
    return {
      photos,
      gifts,
      opened: openedList(base.opened),
      name: str(base.name, 80),
      blessing: str(base.blessing, 360),
      music: base.music ? path(base.music, 'audio') : '',
    }
  } catch (e) {
    cache.forEach(releaseUrl)
    throw e
  }
}
async function config(path: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6500)
  try {
    const response = await fetch(new URL(path, root()), {
      signal: controller.signal,
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-cache',
    })
    if (response.ok) return (await response.json()) as unknown
  } catch {
    /* Static hosts may omit either configuration. */
  } finally {
    clearTimeout(timeout)
  }
}
export async function defaults(): Promise<Settings> {
  const [p, g] = await Promise.all([config('photos/photos.json'), config('gifts/gifts.json')])
  const photos = Array.isArray(p) ? p : object(p).photos
  const gifts = Array.isArray(g) ? g : object(g).gifts
  const common = {
    name: '',
    blessing: 'To the ones I love.',
    ...object(g),
    photos: Array.isArray(photos) ? photos : [],
    opened: [],
  }
  try {
    return parse({ ...common, gifts }, new Map(), true)
  } catch {
    return parse(
      {
        ...common,
        music: '',
        gifts: [tr('奶茶兑换券'), tr('烛光晚餐'), tr('两人的旅行'), tr('电影之夜'), tr('一封信')].map(
          (title, i) => ({
            title,
            type: giftTypes[i],
          }),
        ),
      },
      new Map(),
      true,
    )
  }
}
export async function loadSettings(): Promise<Settings> {
  if (ram) return ram
  let saved: { data: Settings; blobs: Map<string, Media> } | undefined
  let opened: number[] = []
  try {
    await transact(false, (store) => {
      const profile = store.get('collection')
      profile.onsuccess = () => (saved = profile.result)
      const seen = store.get('opened')
      seen.onsuccess = () => (opened = openedList(seen.result))
    })
    if (saved) ram = parse(saved.data, saved.blobs)
  } catch {
    /* No quota or blocked DB should not prevent the original scene. */
  }
  if (!ram) ram = await defaults()
  ram.opened = opened
  return ram
}
