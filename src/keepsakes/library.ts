import { mini } from '../i18n'
import { tr } from '../i18n'
import * as T from 'three'
import type { Photo } from '../studio'
export type Plate = { texture: T.Texture; aspect: number }
function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
async function decode(src: string, limit: number) {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  if (image.decode) await image.decode()
  else if (!image.complete) await new Promise<void>((resolve,reject)=>{
    image.onload=()=>resolve()
    image.onerror=reject
  })
  if (!image.naturalWidth) throw Error(tr('照片无法加载，可更换或删除'))
  const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight))
  const c = surface(
    Math.max(1, Math.round(image.naturalWidth * scale)),
    Math.max(1, Math.round(image.naturalHeight * scale)),
  )
  const ctx = c.getContext('2d', { alpha: false })!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#fff7e8'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(image, 0, 0, c.width, c.height)
  image.removeAttribute('src')
  return c
}
// A bounded working set keeps full-resolution phone photos out of GPU memory.
export class Album {
  plates: Plate[] = []
  private previews: HTMLCanvasElement[] = []
  private ticket = 0
  private close = -1
  private full?: T.Texture
  constructor(
    public photos: Photo[],
    public notice: (s: string) => void,
  ) {}
  async prepare() {
    const token = ++this.ticket
    const limit = Math.max(
      144,
      Math.min(mini ? 480 : 768, Math.round(Math.sqrt((mini ? 1800000 : 4200000) / Math.max(1, this.photos.length)))),
    )
    let failed = 0,
      k = 0
    const work = async () => {
      while (k < this.photos.length && token === this.ticket) {
        const i = k++,
          p = this.photos[i]
        let c: HTMLCanvasElement
        try {
          c = await decode(p.src, limit)
        } catch {
          failed++
          c = surface(480, 360)
          const ctx = c.getContext('2d')!
          ctx.fillStyle = '#101a30'
          ctx.fillRect(0, 0, 480, 360)
          ctx.font = '23px serif'
          ctx.textAlign = 'center'
          ctx.fillStyle = '#f7deaa'
          ctx.fillText(tr('照片读取失败'), 240, 180)
        }
        if (token !== this.ticket) return
        const texture = new T.CanvasTexture(c)
        texture.colorSpace = T.SRGBColorSpace
        texture.anisotropy = 4
        this.previews[i] = c
        this.plates[i] = { texture, aspect: c.width / c.height }
      }
    }
    await Promise.all([work(), work()])
    if (failed && token === this.ticket) this.notice(tr('有 {n} 张照片无法解码，可在设置中替换', failed))
  }
  focus(i: number) {
    if (this.close === i) return
    const last = this.close
    this.close = i
    if (this.full) {
      this.full.dispose()
      this.full.image = this.previews[last]
      this.full.needsUpdate = true
      this.full = undefined
    }
    if (i < 0 || !this.plates[i]) return
    const token = this.ticket
    void decode(this.photos[i].src, mini ? 1024 : 2048)
      .then((image) => {
        if (this.close !== i || token !== this.ticket || this.full) return
        this.full = this.plates[i].texture
        this.full.dispose()
        this.full.image = image
        this.full.needsUpdate = true
      })
      .catch(() => {})
  }
  dispose() {
    this.ticket++
    for (const p of this.plates) p?.texture.dispose()
    this.previews.length = this.plates.length = 0
    this.full = undefined
  }
}
