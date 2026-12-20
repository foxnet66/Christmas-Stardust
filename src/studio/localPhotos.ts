import { tr } from '../i18n'
import { paths, transact, type Media, type Settings } from './store'

type Saved = { data: Settings; blobs: Map<string, Media> }
type Plan = { keys: Set<string>; snapshot: string; count: number }

// Backup ZIPs also embed copies of the sample pictures. Only compare a
// possible match to its bundled original, never send image data anywhere.
async function sampleCopy(file: Blob, src: string) {
  const res = await fetch(new URL('photos/' + src, document.baseURI), { mode: 'same-origin', redirect: 'error' })
  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) throw Error(tr('无法核对示例照片'))
  const original = new Uint8Array(await res.arrayBuffer())
  if (original.length !== file.size) return false
  const local = new Uint8Array(await file.arrayBuffer())
  return original.every((byte, i) => local[i] === byte)
}

async function bundledPhotos(): Promise<{ id: string; src: string }[]> {
  const res = await fetch(new URL('photos/photos.json', document.baseURI), { mode: 'same-origin', redirect: 'error' })
  if (!res.ok) throw Error(tr('无法读取示例相册'))
  const config = await res.json()
  return Array.isArray(config) ? config : config.photos
}

export async function planRemoval(saved?: Saved, catalog = bundledPhotos, matches = sampleCopy): Promise<Plan> {
  const photos = saved?.data.photos ?? []
  const keys = new Set<string>()
  if (saved && photos.some(p => p.src.startsWith('media/'))) {
    const samples = await catalog()
    for (const p of photos) {
      if (!p.src.startsWith('media/')) continue
      const sample = samples.find(s => s.id === p.id)
      const file = saved.blobs.get(p.src)?.blob
      if (sample && file && await matches(file, sample.src)) continue
      keys.add(p.src)
    }
  }
  return { keys, snapshot: JSON.stringify(photos), count: photos.filter(p => keys.has(p.src)).length }
}

export function withoutImports(saved: Saved, plan: Plan): Saved {
  if (JSON.stringify(saved.data.photos) !== plan.snapshot) throw Error(tr('相册已变更'))
  const photos = saved.data.photos.filter(p => !plan.keys.has(p.src))
  const data = { ...saved.data, photos }
  const keep = new Set(paths(data))
  const blobs = new Map(saved.blobs)
  for (const key of plan.keys) if (!keep.has(key)) blobs.delete(key)
  return { ...saved, data, blobs }
}

export async function inspectImports() {
  let saved: Saved | undefined
  await transact(false, store => {
    const request = store.get('collection')
    request.onsuccess = () => { saved = request.result }
  })
  return planRemoval(saved)
}

// Re-read in the same write transaction. Never replace newer gifts, music
// or the separate opened record with a stale copy from the confirmation page.
export async function removeImports(plan: Plan) {
  if (!plan.count) return
  await transact(true, store => {
    const request = store.get('collection')
    request.onsuccess = () => {
      try {
        store.put(withoutImports(request.result, plan), 'collection')
      } catch {
        store.transaction.abort()
      }
    }
  })
}
