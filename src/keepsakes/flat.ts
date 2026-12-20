import { mini } from '../i18n'
import { locale } from '../i18n'
// Projected ornaments for browsers without WebGL2. The same world positions,
// click tests, timing, crop metadata and greeting are used in both renderers.
import type { Texture, CanvasTexture } from 'three'
import type { Settings, Photo } from '../studio'
import { clamp, smooth, TAU, rng } from '../utils/math'
import { photoCrop } from './crop'
import { inscription } from './finale'

type Paint = CanvasRenderingContext2D
type Ink = string | CanvasGradient
type Print = { texture: Texture; aspect: number }
const gold = ['#855021', '#ecba68', '#fff5c7', '#c38d46', '#fdd893', '#874613']
const paper = ['#b49371', '#f7e6c8', '#fff8e6', '#edd6b4', '#c6a17e']
const ruby = ['#320919', '#8d1830', '#c04454', '#78132b', '#33081a']
function gradient(c: Paint, colors: string[], x = -95, y = 0, w = 190, h = 0) {
  const g = c.createLinearGradient(x, y, x + w, y + h)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function glow(c: Paint, x: number, y: number, r: number, color = '#ffd783') {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color + 'ca')
  g.addColorStop(0.2, color + '5c')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function mark(c: Paint, d: string | Path2D, fill?: Ink, line?: Ink, lw = 1) {
  const shape = typeof d === 'string' ? new Path2D(d) : d
  if (fill) {
    c.fillStyle = fill
    c.fill(shape)
  }
  if (line) {
    c.strokeStyle = line
    c.lineWidth = lw
    c.stroke(shape)
  }
}
function rect(x: number, y: number, w: number, h: number, r = 2) {
  const p = new Path2D()
  if (p.roundRect) p.roundRect(x, y, w, h, r)
  else p.rect(x, y, w, h)
  return p
}
function oval(x: number, y: number, w: number, h = w) {
  const p = new Path2D()
  p.ellipse(x, y, w, h, 0, 0, TAU)
  return p
}
function star(c: Paint, x: number, y: number, r: number, points = 4, fill: Ink = '#fff0c3') {
  const p = new Path2D()
  for (let i = 0; i < points * 2; i++) {
    const a = (TAU * i) / (points * 2),
      d = i % 2 ? r * (points === 4 ? 0.19 : 0.46) : r
    p.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d)
  }
  p.closePath()
  mark(c, p, fill)
}
function knot(c: Paint, release: number, ivory = false) {
  c.save()
  const tones = ivory ? paper : gold
  for (let i = 0; i < 2; i++) {
    c.scale(-1, 1)
    c.save()
    c.rotate(0.05 + release * 0.67)
    const g = gradient(c, tones, 4, -30, 32, 46)
    mark(c, 'M0 -5 C33 -1 39 19 78 16 L67 24 L81 34 C32 31 31 9 0 5Z', g, '#f6d691', 0.65)
    c.scale(1 + 0.21 * release, 1 - 0.64 * release)
    mark(c, 'M0 -4 C21 -24 50 -45 54 -19 Q60 12 2 4Z', g, '#fff2c8', 0.9)
    mark(c, 'M5 0 Q47 -21 51 -9 Q46 6 5 0', gradient(c, ['#754317', '#e9c282', '#773a13'], 4, -8, 56, 5))
    mark(c, 'M2 1 Q21 -6 31 -19', undefined, '#fff7dd', 0.8)
    c.restore()
  }
  mark(c, rect(-9, -8, 18, 17, 4), gradient(c, tones, -9, -9, 17, 12), '#fff1c8')
  c.restore()
}
function facets(c: Paint, o: number) {
  const foil = gradient(c, gold)
  const body = 'M-87 -27 L-62 -12 L59 -12 L87 -27 V59 L59 76 H-62 L-87 59Z'
  mark(c, body, gradient(c, ['#294065', '#0f1c39', '#233758', '#0d1833', '#071126']), '#d6a557', 1.5)
  mark(c, 'M-62 -12 V76 L-87 59 V-27Z', '#6494c747')
  mark(c, 'M59 -12 V76 L87 59 V-27Z', '#0206176e')
  mark(c, 'M-86 52 L-62 67 H59 L86 52', undefined, foil, 2)
  const chain = [
    [-80, 18],
    [-62, 36],
    [-49, 29],
    [-33, 43],
    [-17, 17],
    [1, 23],
    [18, 9],
    [11, 41],
    [30, 46],
    [45, 31],
    [71, 23],
    [81, 14],
  ]
  const path = new Path2D()
  for (const [i, [x, y]] of chain.entries()) {
    path.lineTo(x, y)
    star(c, x, y, i % 3 === 0 ? 6 : 3)
  }
  mark(c, path, undefined, '#ecc280', 0.86)
  mark(c, 'M-87 -27L-62 -42H59L87 -27L59 -12H-62Z', o > 0.08 ? '#b7782c' : '#080d1c', foil, 2)
  c.save()
  const lift = smooth(0.19, 0.65, o)
  c.translate(123 * lift, -39 * lift - 54 * Math.sin(lift * 2.6))
  c.rotate(0.62 * lift)
  mark(
    c,
    'M-92 -52V-26L-62 -9H60L92 -26V-52Z',
    gradient(c, ['#111730', '#405880', '#14213c', '#080c21']),
    foil,
    2,
  )
  mark(c, 'M-92 -52L-62 -69H60L92 -52L60 -35H-62Z', gradient(c, ['#203460', '#53719e', '#142549']), foil, 2)
  star(c, 0, -52, 15, 8, foil)
  mark(c, 'M-91 -32 L-62 -16 H60 L91 -32', undefined, foil, 2)
  c.restore()
}
function parcel(c: Paint, o: number, tall: boolean) {
  const foil = gradient(c, gold)
  const undo = smooth(0.1, 0.49, o)
  const lift = smooth(0.24, 0.69, o)
  if (tall) c.scale(0.79, 1.1)
  const front = tall ? rect(-84, -22, 168, 109, 5) : 'M-88 -24 V53 C-88 84 88 84 88 53 V-24 Z'
  mark(
    c,
    front,
    gradient(c, tall ? ['#8f5525', '#d79c48', '#ffde94', '#dbad65', '#a87334', '#523015'] : ruby),
    foil,
    1.7,
  )
  mark(c, tall ? 'M-83 78H83' : 'M-88 46C-88 77 88 77 88 46', undefined, foil, 2)
  const band = gradient(c, tall ? paper : gold, -15, 0, 30, 0)
  mark(c, tall ? rect(-15, -19, 30, 106) : 'M-15 -19 H15V75 Q0 77 -15 75Z', band, '#eec980', 0.7)
  if (tall) mark(c, rect(-84, 18, 168, 20), gradient(c, paper, 0, 18, 0, 20))
  mark(
    c,
    tall ? rect(-84, -34, 168, 21, 3) : oval(0, -26, 87, 19),
    o > 0.13 ? '#b47128' : '#703019',
    foil,
    1.6,
  )
  c.save()
  c.translate((tall ? 112 : -127) * lift, -49 * lift - 48 * Math.sin(lift * 2.36))
  c.rotate((tall ? 0.42 : -0.54) * lift)
  mark(
    c,
    tall ? rect(-89, -48, 178, 34, 3) : 'M-93 -51 V-29 C-93 6 93 6 93 -29V-51Z',
    gradient(c, tall ? gold : ruby),
    foil,
    1.8,
  )
  mark(
    c,
    tall ? rect(-89, -59, 178, 14, 4) : oval(0, -51, 93, 19),
    gradient(c, tall ? paper : ['#a3474c', '#dd6771', '#8f1f35']),
    foil,
    1.6,
  )
  mark(c, rect(-16, -54, 32, tall ? 40 : 51), band)
  c.translate(0, -56)
  knot(c, undo, tall)
  c.restore()
}
function casket(c: Paint, o: number) {
  const foil = gradient(c, gold)
  const pine = gradient(c, ['#062823', '#17604d', '#0f443c', '#082c25', '#06221d'])
  const lift = smooth(0.22, 0.61, o)
  c.save()
  c.translate(0, -29)
  c.scale(1, 1 + 0.57 * lift)
  mark(c, 'M-93 25 V-8 Q-93 -49 -60 -50H60Q93 -49 93 -8V25Z', pine, foil, 3)
  for (const x of [-67, 55]) mark(c, rect(x, -50, 12, 72), foil)
  mark(c, rect(-92, 12, 184, 13), foil)
  if (lift > 0) {
    c.globalAlpha *= lift
    mark(c, rect(-86, -42, 172, 62, 7), '#431525', foil, 4)
    mark(c, rect(-79, -34, 158, 47, 3), '#6d2339', foil, 1)
    star(c, 0, -11, 17, 8, foil)
  }
  c.restore()
  mark(c, rect(-93, -4, 186, 78, 7), pine, foil, 2)
  mark(c, rect(-89, 65, 178, 9), foil)
  for (const s of [-1, 1]) {
    mark(c, rect(s * 61 - 6, -4, 12, 78), foil)
    for (const y of [6, 19, 53, 66]) mark(c, oval(s * 61, y, 2.6), '#472a17', '#ffe4a9')
    c.save()
    c.scale(s, 1)
    mark(c, 'M70 73Q71 52 92 51V72Z', foil)
    mark(c, 'M8 49 Q31 55 41 36 Q47 27 37 26C26 25 27 39 32 35', undefined, foil, 1.3)
    mark(c, 'M9 48Q22 26 28 40Q19 48 9 48', foil)
    c.restore()
  }
  if (lift > 0) {
    c.save()
    c.globalAlpha *= lift
    mark(c, 'M-92 -4L-85 -29H85L92 -4Z', '#ae752d', foil, 2)
    c.restore()
  }
  c.save()
  c.translate(0, -13 - lift * 13)
  c.rotate(-1.8 * smooth(0.03, 0.29, o))
  mark(c, rect(-12, -3, 24, 35, 5), gradient(c, gold, -9, -15, 16, 41), '#ffdf9f')
  mark(c, oval(0, 13, 4.5), '#33211a')
  mark(c, 'M0 13L-3 25H3Z', '#33211a')
  c.restore()
}
function letter(c: Paint, o: number) {
  const flap = smooth(0.18, 0.56, o)
  const wax = smooth(0.035, 0.27, o)
  const foil = gradient(c, gold)
  mark(c, rect(-96, -60, 192, 120, 5), gradient(c, paper), foil, 1.6)
  mark(c, 'M-96 -60L0 4L96 -60', '#ae7849')
  mark(c, 'M-96 59L0 -7L96 59Z', gradient(c, paper, 0, 59, 0, -68), '#ac845b')
  c.save()
  c.translate(0, -59)
  c.scale(1, Math.cos(flap * Math.PI))
  mark(c, 'M-96 0H96L0 80Z', gradient(c, paper, 0, 0, 0, 80), foil, 2)
  mark(c, 'M-90 1L0 74L90 1', undefined, '#b78138', 0.8)
  c.restore()
  c.save()
  c.translate(90 * wax, 9 - 50 * wax)
  c.rotate(-wax * 1.32)
  c.globalAlpha *= 1 - smooth(0.48, 0.9, o)
  const red = gradient(c, ['#6a0b21', '#cd3c4c', '#720b1b', '#a9293a'], -25, -20, 45, 41)
  const p = new Path2D()
  for (let j = 0; j < 52; j++) {
    const a = (j * TAU) / 52,
      r = 23 + Math.sin(j * 2.2) + 2 * Math.sin(a * 5)
    p.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  mark(c, p, red, '#741125')
  mark(c, oval(0, 0, 18), red, '#fe8187', 1.8)
  star(c, 0, 0, 13, 8, foil)
  c.restore()
}
function gift(c: Paint, i: number, o: number) {
  c.rotate(0.024 * Math.sin(o * 96) * smooth(0, 0.07, o) * (1 - smooth(0.08, 0.22, o)))
  if (i === 0 || i === 3) parcel(c, o, i === 3)
  else if (i === 1) facets(c, o)
  else if (i === 2) casket(c, o)
  else letter(c, o)
  if (o < 0.07) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  const flash = smooth(0.08, 0.33, o) * (1 - smooth(0.56, 0.95, o))
  c.globalAlpha *= 0.28 * smooth(0.1, 0.3, o) + 0.62 * flash
  c.translate(0, i === 2 ? -15 : -22)
  c.save()
  c.scale(1, 0.42 + flash * 0.53)
  glow(c, 0, 0, 99)
  c.restore()
  const seed = rng(462 + i)
  for (let j = 0; j < 102; j++) {
    const d = clamp((o - 0.24 - seed() * 0.26) * 2)
    const x = (seed() - 0.5) * (100 + 230 * d),
      y = -d * (65 + seed() * 210) + d * d * 61
    const r = Math.sin(d * Math.PI) * (0.5 + seed() ** 3 * 4.3)
    if (r > 0) star(c, x, y, r)
  }
  c.restore()
}
function frame(c: Paint, photo: Photo, img: CanvasImageSource | undefined, w: number, h: number) {
  const style = photo.style
  const rim = [0.048, 0.066, 0.083, 0.058, 0.068][style] ?? 0.058
  const d = (Math.max(w, h) * rim) / (1 + 2 * rim)
  const extra = style === 0 ? d * 1.82 : 0
  const foil = gradient(c, gold, -w / 2, -h / 2, w, h)
  const outer = (f: number) => {
    const x = w / 2 - d * f,
      top = -h / 2 + d * f,
      bottom = h / 2 - (d + extra) * f
    if (style !== 1) return rect(-x, top, x * 2, bottom - top, Math.max(1, d * (0.58 - f * 0.47)))
    const a = Math.min(x, (bottom - top) * 0.34)
    const p = new Path2D()
    p.moveTo(-x, bottom)
    p.lineTo(-x, top + a)
    p.bezierCurveTo(-x, top - 0.335 * a, x, top - 0.335 * a, x, top + a)
    p.lineTo(x, bottom)
    p.closePath()
    return p
  }
  const base =
    [
      paper,
      gold,
      ['#7e441d', '#db9f4e', '#97622e', '#fad887', '#77401b'],
      ['#fffcf1cc', '#c5f7ff73', '#6c7c94a1', '#efeddac9'],
      ruby,
    ][style] ?? paper
  mark(c, outer(0), gradient(c, base, -w / 2, -h / 2, w, h), style === 3 ? '#ecfbff' : foil, 1.4)
  if (style !== 0) {
    mark(c, outer(0.2), undefined, style === 3 ? '#eefeffb5' : foil, 0.95)
    mark(c, outer(0.84), undefined, style === 3 ? '#def6f8' : foil, 1.2)
  }
  if (style === 1 || style === 2) {
    for (const k of [-1, 1]) {
      const x = k * (w - d) * 0.5
      for (let y = -h / 2 + (style === 1 ? h * 0.34 : d * 0.55); y < h / 2 - d * 0.35; y += d * 0.65) {
        mark(c, oval(x, y, style === 2 ? d * 0.18 : d * 0.102), foil, '#925623', 0.26)
      }
    }
    if (style === 2)
      for (const sign of [-1, 1]) {
        c.save()
        c.scale(1, sign)
        for (const k of [-1, 1]) {
          c.save()
          c.scale(k, 1)
          c.translate(-w * 0.5 + d * 0.51, -h * 0.5 + d * 0.51)
          mark(
            c,
            'M0 1Q8 -6 14 2C20 8 26 -5 16 -3 M1 0 Q-5 7 2 14 C9 21 -5 22 -2 16',
            undefined,
            '#f6d590',
            1.3,
          )
          star(c, 0, 0, d * 0.47, 8, foil)
          c.restore()
        }
        c.restore()
      }
  }
  if (style === 4 || style === 3)
    for (const k of [-1, 1])
      for (const l of [-1, 1]) {
        const x = (k * (w - d)) / 2,
          y = (l * (h - d)) / 2
        mark(c, oval(x, y, d * 0.25), foil)
        star(c, x, y, d * 0.49)
      }
  if (style === 0) {
    c.save()
    c.translate(0, h / 2 - d * 1.4)
    mark(c, 'M-21 0 H-7 M7 0H21', undefined, foil, 0.9)
    star(c, 0, 0, 5, 4, foil)
    c.restore()
  }
  mark(c, outer(1), '#172237', '#412010', 1.2)
  const iw = Number((img as HTMLCanvasElement)?.width),
    ih = Number((img as HTMLCanvasElement)?.height)
  if (!img || !iw || !ih) return
  const p = photoCrop(iw / ih, photo.x, photo.y, photo.style)
  const wide = w - 2 * d,
    high = h - 2 * d - extra
  const scale = Math.max(wide / (iw * p.width), high / (ih * p.height))
  c.save()
  c.clip(outer(1))
  c.imageSmoothingQuality = 'high'
  c.drawImage(
    img,
    iw * p.left,
    ih * p.top,
    iw * p.width,
    ih * p.height,
    (-iw * p.width * scale) / 2,
    (-ih * p.height * scale - extra) / 2,
    iw * p.width * scale,
    ih * p.height * scale,
  )
  c.restore()
}
function orbit(c: Paint, w: number, h: number, t: number, front: boolean) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (const s of [-1, 1]) {
    c.save()
    c.rotate(s * 0.39)
    const a = front ? 0 : Math.PI
    const p = new Path2D()
    p.ellipse(0, 0, w * 0.87, h * 0.38, 0, a, a + Math.PI)
    mark(c, p, undefined, '#ffe09c75', 0.74)
    for (let i = 0; i < 72; i++) {
      const u = (t * 1.48 + i * 0.041 + s * 1.6 + TAU * 2) % TAU
      if (u < Math.PI !== front) continue
      const x = Math.cos(u) * w * 0.87,
        y = Math.sin(u) * h * 0.38
      const f = (i + 1) / 72
      if (i === 71) {
        glow(c, x, y, 14)
        star(c, x, y, 10)
      } else {
        c.fillStyle = 'rgba(255,211,126,' + f * f + ')'
        c.fillRect(x, y, 0.9 + f * 1.3, 0.9 + f * 1.3)
      }
    }
    c.restore()
  }
  c.restore()
}

function dust() {
  const random = rng(4118)
  return Array.from({ length: 3100 }, (_, i) => {
    const a = random() * TAU,
      tail = 1 - random() ** 2 * 0.13
    const x = Math.sin(a) ** 3
    const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.25) / 16
    const noise = 0.012 + random() ** 4 * 0.15
    const angle = TAU * random(),
      cluster = i % 7
    const radius = 0.25 + random() * 0.87
    return {
      x: x * tail + (random() - 0.5) * noise,
      y: y * tail + (random() - 0.5) * noise,
      angle,
      r: 0.7 + 3.35 * random(),
      power: random() ** 2,
      tx: Math.sin(cluster * 2.692) * 0.8,
      ty: Math.cos(cluster * 2.692) * 0.65,
      vx: Math.cos(angle) * radius,
      vy: Math.sin(angle) * radius,
      delay: cluster * 0.18,
    }
  })
}
export class Flat {
  private canvas = document.createElement('canvas')
  private c = this.canvas.getContext('2d')!
  private w = 0
  private h = 0
  private dots?: ReturnType<typeof dust>
  private title?: CanvasTexture
  private source?: string
  constructor() {
    this.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none'
    this.canvas.setAttribute('aria-hidden', 'true')
    document.body.append(this.canvas)
  }
  begin(w: number, h: number, _focus: number, _dim: number) {
    this.w = w
    this.h = h
    const scale = Math.min(devicePixelRatio || 1, mini ? 1.25 : 2, Math.sqrt((mini ? 920000 : 2600000) / (w * h)))
    const a = Math.round(scale * w),
      b = Math.round(scale * h)
    if (this.canvas.width !== a || this.canvas.height !== b) {
      this.canvas.width = a
      this.canvas.height = b
    }
    this.c.setTransform(a / w, 0, 0, b / h, 0, 0)
    this.c.clearRect(0, 0, w, h)
  }
  draw(
    kind: 'photo' | 'gift',
    index: number,
    photo: Photo | undefined,
    image: CanvasImageSource | undefined,
    x: number,
    y: number,
    width: number,
    height: number,
    angle: number,
    alpha: number,
    hover: number,
    focus: number,
    open: number,
    opened: boolean,
    time: number,
  ) {
    if (alpha < 0.003 || width <= 0.1 || height <= 0.1) return
    if (kind === 'photo') {
      const side = Math.max(width, height)
      width = Math.max(width, side * 0.45)
      height = Math.max(height, side * 0.45)
    }
    const c = this.c
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.globalAlpha = clamp(alpha)
    const scale = Math.max(width, height) / 200
    c.scale(scale, scale)
    const w = width / scale,
      h = height / scale
    const sparkle = clamp((1 - focus) * hover + (kind === 'gift' ? focus * (1 - smooth(0.1, 0.53, open)) : 0))
    const halo = (front: boolean) => {
      if (sparkle > 0.012) {
        c.save()
        c.globalAlpha *= sparkle
        if (!front) glow(c, 0, 0, 177)
        orbit(c, w, h, time, front)
        c.restore()
      }
    }
    if (focus < 0.99) {
      c.save()
      c.globalAlpha *= 1 - smooth(0, 0.32, focus)
      const top = kind === 'photo' ? -h / 2 : -h * [0.31, 0.4, 0.39, 0.3, 0.5][index]
      const foil = gradient(c, gold, -32, top - 80, 57, 96)
      const chain = new Path2D()
      const span = photo?.style === 1 ? 0.15 : 0.29
      const endX = clamp(((this.w * 0.5 - x) * 0.45) / scale, -247, 247)
      const endY = top - 84
      chain.moveTo(endX, endY)
      chain.lineTo(0, top - 57)
      glow(c, endX, endY, 14)
      chain.moveTo(-w * span, top + 12)
      chain.lineTo(0, top - 57)
      chain.lineTo(w * span, top + 12)
      mark(c, chain, undefined, foil, 2.45)
      mark(c, oval(0, top - 57, 7), undefined, foil, 2.4)
      c.restore()
    }
    halo(false)
    c.save()
    c.shadowBlur = clamp(scale * 16, 3, 22)
    c.shadowColor = '#10081291'
    c.shadowOffsetY = scale * 8
    mark(c, rect(-w * 0.365, -h * 0.225, w * 0.73, h * 0.45, 6), '#080a17a2')
    c.restore()
    if (kind === 'photo' && photo) frame(c, photo, image, w, h)
    if (kind === 'gift') {
      c.save()
      c.scale(w / [190, 184, 186, 145, 192][index], h / [157, 144, 157, 192, 120][index])
      gift(c, index, open)
      c.restore()
    }
    halo(true)
    if (opened && kind === 'gift') {
      c.save()
      c.globalAlpha *= 1 - focus
      const r = clamp(4.3 / scale, 12, 24)
      glow(c, 0.36 * w, -0.28 * h, r * 2)
      star(c, 0.36 * w, -0.28 * h, r, 5, '#ffe68c')
      star(c, 0.36 * w, -0.28 * h, r * 0.52, 5, '#ffffe1')
      c.restore()
    }
    c.restore()
  }
  finale(t: number, data: Settings, photos: Print[]) {
    const c = this.c,
      m = Math.min(this.w, this.h)
    const side = m * 0.425
    c.save()
    c.translate(this.w / 2, this.h / 2)
    if (t < 5.4) {
      for (let i = photos.length - 1; i >= 0; i--) {
        const { texture, aspect } = photos[i]
        const img = texture.image as HTMLCanvasElement
        const a = i * 2.358 + t * 0.34
        const life = (t - (i / Math.max(1, photos.length - 1)) * 2.55) / 2.73
        if (life < 0 || life >= 1 || !img?.width) continue
        const fade = smooth(0, 0.3, life) * (1 - smooth(0.78, 1, life))
        const reach = 0.2 + life * life * 1.72
        const f = m * (0.07 + 0.51 * life ** 2)
        const w = f * Math.min(1, aspect),
          h = f * Math.min(1, 1 / aspect)
        c.save()
        c.globalAlpha = fade
        c.translate(side * reach * Math.sin(a), (1 - life) * m * 0.16 + side * reach * Math.cos(a) * 0.8)
        c.rotate(0.24 * Math.sin(a))
        const edge = f * 0.039
        mark(
          c,
          rect(-w / 2 - edge, -h / 2 - edge, w + 2 * edge, h + 2 * edge, edge * 0.42),
          '#faf1da',
          '#e9bb7e',
          edge * 0.36,
        )
        c.drawImage(img, -w / 2, -h / 2, w, h)
        c.restore()
      }
    }
    if (t > 3.7 && t < 13) {
      const dots = (this.dots ??= dust())
      const shift = smooth(3.85, 6.9, t)
      const beat = 1 + 0.022 * Math.sin(t * 5) + 0.012 * Math.sin(t * 10)
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = '#ffe3a8'
      for (let i = 0; i < dots.length; i++) {
        const q = dots[i],
          tr = smooth(3.77 + q.power, 6.43 + q.power * 0.47, t),
          a = q.angle + t * 0.7
        let x = q.x * beat * tr + q.r * Math.cos(a) * (1 - tr)
        let y = q.y * beat * tr + q.r * Math.sin(a) * (1 - tr)
        const phase = t - 9.63 - q.delay
        const launch = smooth(-0.17, 0.48, phase)
        const v = clamp((phase - 0.35) / 1.5)
        const velocity = 1 - (1 - v) ** 2
        x += (q.tx - x) * launch + q.vx * velocity
        y += (q.ty - y) * launch + q.vy * velocity + 0.41 * v * v
        const size = (0.78 + q.power * 1.33) * clamp(m / 700, 0.68, 1.6)
        c.globalAlpha =
          smooth(3.7, 4.79, t) * (0.65 + 0.31 * Math.sin(2.61 * t + i * 4.8)) * (1 - smooth(0.31, 1, v))
        if (i % 73 === 0) {
          glow(c, x * side, y * side, 13 * size)
          star(c, x * side, y * side, 6 * size)
        } else if (v > 0.008 && i % 2 === 0) {
          const dx = q.vx * (1 - v) * 0.12,
            dy = (q.vy * (1 - v) + 0.41 * v) * 0.12
          c.lineWidth = size * 0.78
          c.strokeStyle = '#f8c67b'
          c.beginPath()
          c.moveTo((x - dx) * side, (y - dy) * side)
          c.lineTo(x * side, y * side)
          c.stroke()
        } else c.fillRect(x * side, y * side, size, size)
      }
      if (t >= 6.1 && t <= 10.27) {
        const key = JSON.stringify([locale, data.name, data.blessing])
        if (this.source !== key || !this.title) {
          this.source = key
          this.title?.dispose()
          this.title = inscription(data)
        }
        c.globalCompositeOperation = 'source-over'
        const w = m * 0.615
        c.globalAlpha = shift * smooth(6.1, 7.42, t) * (1 - smooth(9.25, 10.27, t))
        c.drawImage(this.title.image, -w / 2, -w * 0.306 - m * 0.021, w, w * 0.612)
      }
    }
    c.restore()
  }
  dispose() {
    this.title?.dispose()
    this.source = undefined
    this.dots = undefined
    this.canvas.remove()
  }
}
