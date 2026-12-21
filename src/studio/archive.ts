import { tr, sample } from '../i18n'
import {
  assets,
  attach,
  encoded,
  mapped,
  mime,
  parse,
  paths,
  publicPath,
  ref,
  releaseUrl,
  type Media,
  type Settings,
} from './store'

const manifest = 'stardust.json'
const utf = new TextEncoder()
const payload = (data: Settings) => JSON.stringify({ version: 2, ...data, opened: [] }, null, 2)
const chunk = 1024 * 1024

export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  const src = URL.createObjectURL(blob)
  link.href = src
  link.download = name
  link.rel = 'noopener'
  const host = document.querySelector('dialog#stardust-studio') ?? document.body
  host.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(src), 60000)
}
export const configuration = (s: Settings) => new Blob([payload(encoded(s))], { type: 'application/json' })

// Store media as-is. Already-compressed photos and videos need no further
// deflation. Chunked reads keep large movies off the JavaScript heap.
export async function archive(s: Settings, gift: boolean | 'standalone' = false): Promise<Blob> {
  const { Zip, ZipPassThrough } = await import('three/addons/libs/fflate.module.js')
  const filemap = new Map<string, { key: string; blob: Blob }>()
  const entries = new Map<string, Blob>()
  for (const path of new Set(paths(s))) {
    const asset = assets.get(path)
    if (asset && gift && s.photos.some((p) => p.src === path)) {
      // Re-encode personal photos instead of including original EXIF in gifts.
      const image = new Image()
      image.src = path
      await image.decode()
      const c = document.createElement('canvas')
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
      c.width = Math.max(1, Math.round(image.naturalWidth * scale))
      c.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(image, 0, 0, c.width, c.height)
      const blob = await new Promise<Blob>((ok, no) =>
        c.toBlob((b) => (b ? ok(b) : no(Error('photo'))), 'image/jpeg', 0.88),
      )
      c.width = c.height = 1
      filemap.set(path, { key: 'media/' + ref() + '.jpg', blob })
    } else if (asset) filemap.set(path, asset)
    else if (gift === true) continue
    else {
      const name = publicPath(path)
      const res = await fetch(path, { mode: 'same-origin', redirect: 'error' })
      if (!res.ok || res.headers.get('content-type')?.includes('text/html'))
        throw Error(tr('素材加载失败，请检查 ') + name)
      filemap.set(path, {
        key: 'media/' + ref() + '.' + name.split('.').pop()!.toLowerCase(),
        blob: await res.blob(),
      })
    }
  }
  const source = gift === 'standalone' ? { ...s, photos: s.photos.map((p) => sample(p)) } : s
  const settings = mapped(source, (path) => filemap.get(path)?.key ?? publicPath(path))
  if (gift)
    settings.photos.forEach((p, i) => {
      const name = assets.get(s.photos[i].src)?.name
      if (name && name.replace(/\.[^.]*$/, '') === p.title) p.title = ''
    })
  entries.set(manifest, new Blob([utf.encode(payload(settings))]))
  filemap.forEach((a) => entries.set(a.key, a.blob))
  if (
    Array.from(entries.values()).reduce((n, f) => n + f.size + 256, 0) > 0xffffffff ||
    entries.size >= 65535
  )
    throw Error(tr('本次素材超出标准 ZIP 容量，请分批备份'))
  const parts: Blob[] = []
  const stream = new Zip((e, chunk) => {
    if (e) throw e
    parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
  })
  for (const [name, blob] of entries) {
    const entry = new ZipPassThrough(name)
    stream.add(entry)
    for (let offset = 0; offset < blob.size; offset += chunk) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + chunk).arrayBuffer())
      entry.push(bytes, offset + chunk >= blob.size)
    }
  }
  stream.end()
  return new Blob(parts, { type: 'application/zip' })
}

export async function unpack(file: File, current?: Settings): Promise<Settings> {
  const media = new Map<string, Media>()
  let json: Blob = file
  if (/\.zip$/i.test(file.name)) {
    const { Unzip } = await import('three/addons/libs/fflate.module.js')
    const seen = new Set<string>()
    let config: Blob | undefined
    const stream = new Unzip((entry) => {
      const name = entry.name
      if (
        entry.compression !== 0 ||
        seen.has(name) ||
        (name !== manifest && (!/^media\/[0-9a-f]{24}\.[a-z0-9]+$/.test(name) || !mime(name)))
      )
        throw Error(tr('请使用此编辑器导出的原始 ZIP 包'))
      seen.add(name)
      const chunks: Blob[] = []
      entry.ondata = (e, bytes, done) => {
        if (e) throw e
        chunks.push(new Blob([bytes as Uint8Array<ArrayBuffer>]))
        if (!done) return
        if (name === manifest) config = new Blob(chunks)
        else
          media.set(name, {
            key: name,
            blob: new Blob(chunks, { type: mime(name) }),
            name: tr('本地素材.') + name.split('.').pop(),
          })
      }
      entry.start()
    })
    for (let offset = 0; offset < file.size; offset += chunk)
      stream.push(
        new Uint8Array(await file.slice(offset, offset + chunk).arrayBuffer()),
        offset + chunk >= file.size,
      )
    if (!config || media.size + 1 !== seen.size) throw Error(tr('缺少素材或配置，请选择完整备份'))
    json = config
  } else {
    if (!current) throw Error()
    for (const url of paths(current)) {
      const asset = assets.get(url)
      if (asset) media.set(asset.key, asset)
    }
  }
  if (json.size > 16 * chunk) throw Error(tr('配置文件过大'))
  let raw
  try {
    raw = JSON.parse(await json.text())
  } catch {
    throw Error(tr('配置内容无法解析'))
  }
  return { ...parse(raw, media), opened: [] }
}

type NativeFace = { boundingBox: DOMRectReadOnly }
export async function photoFile(file: File) {
  const src = attach(file, file.name)
  const image = new Image()
  image.src = src
  try {
    await image.decode()
  } catch {
    releaseUrl(src)
    throw Error(tr('无法读取照片，请试用 JPEG、PNG 或 WebP'))
  }
  const width = image.naturalWidth,
    height = image.naturalHeight
  let x = 0.5,
    y = 0.38
  const Detector = (
    window as unknown as {
      FaceDetector?: new () => { detect: (img: HTMLImageElement) => Promise<NativeFace[]> }
    }
  ).FaceDetector
  // Keep the whole original field whenever it fits. Detect the group only
  // for very wide / panoramic and unusually tall images which must crop.
  if (Detector && (width / height > 1.62 || width / height < 0.56)) {
    try {
      const hits = await new Detector().detect(image)
      if (hits.length) {
        const boxes = hits.map((h) => h.boundingBox)
        x = (Math.min(...boxes.map((b) => b.x)) + Math.max(...boxes.map((b) => b.right))) / (2 * width)
        y = (Math.min(...boxes.map((b) => b.y)) + Math.max(...boxes.map((b) => b.bottom))) / (2 * height)
      }
    } catch {
      /* FaceDetector is optional and local only. */
    }
  }
  return { src, x, y }
}
