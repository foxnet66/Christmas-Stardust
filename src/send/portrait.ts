import { tr, wish } from '../i18n'
import type { Settings, Photo } from '../studio/store'
import { rng, TAU, clamp, smooth } from '../utils/math'

export function picture(src: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fail(Error('image'))
    img.src = src
  })
}
type C = CanvasRenderingContext2D
function surface(width = 900) {
  const a = document.createElement('canvas')
  a.width = width
  a.height = (width * 4) / 3
  const c = a.getContext('2d')!
  c.scale(width / 900, width / 900)
  return c
}
function halo(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function star(c: C, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  c.beginPath()
  c.moveTo(0, -1.25)
  for (let k = 0; k < 4; k++) {
    c.quadraticCurveTo(0.06, -0.065, 1, 0)
    c.rotate(Math.PI / 2)
  }
  c.closePath()
  c.fillStyle = '#fff3cf'
  c.fill()
  c.restore()
}
function dot(c: C, x: number, y: number, r: number) {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}
const gold = ['#c18340', '#ffda91', '#ffecc2', '#ffedc7', '#e4b16e', '#fff8e2']
function sky(c: C) {
  const random = rng(885)
  c.fillStyle = '#030816'
  c.fillRect(0, 0, 900, 1200)
  halo(c, 440, 476, 673, '#1c355a')
  halo(c, 460, 640, 405, '#8a56305e')
  for (let i = 0; i < 1400; i++) {
    c.globalAlpha = random() ** 3 * 0.84
    c.fillStyle = gold[i % gold.length]
    dot(c, random() * 900, random() * 1200, 0.4 + random() * 1.36)
  }
  c.globalAlpha = 1
  for (const d of [29, 40]) {
    c.strokeStyle = d === 29 ? '#bd8e5f' : '#b0875166'
    c.lineWidth = d === 29 ? 1.8 : 1
    c.beginPath()
    c.moveTo(450, 81 - d)
    c.bezierCurveTo(320, 81 - d, d, 62, d, 384)
    c.lineTo(d, 1200 - d)
    c.lineTo(900 - d, 1200 - d)
    c.lineTo(900 - d, 384)
    c.bezierCurveTo(900 - d, 62, 580, 81 - d, 450, 81 - d)
    c.stroke()
  }
  for (const x of [52, 848]) {
    for (const y of [395, 860, 1148]) star(c, x, y, 10)
  }
  star(c, 450, 46, 21)
  c.save()
  c.translate(450, 868)
  c.scale(1, 0.094)
  halo(c, 0, 0, 390, '#f3a95aae')
  c.restore()
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = gold[i % 6]
    c.globalAlpha = random() ** 3
    const x = (random() - 0.5) * 700
    dot(c, 450 + x, 861 + Math.sin(x * 0.015) * 4 + (random() - 0.5) * 72 * random(), random() ** 3 * 2.1)
  }
  c.globalAlpha = 1
}
function pine(c: C) {
  const random = rng(215)
  c.globalCompositeOperation = 'lighter'
  for (let level = 0; level < 12; level++) {
    const y = 246 + level * 45
    const r = 52 + level * 20
    for (let j = 0; j < 45; j++) {
      const cos = Math.cos(j * 2.3999)
      const x = r * cos * (0.82 + 0.21 * random())
      const length = (48 + level * 4) * (0.68 + random() * 0.42)
      const b = y + random() * 42
      const light = 0.18 + 0.59 * random()
      for (let k = 0; k < 52; k++) {
        const t = random() ** 0.68
        const px = 450 + x * t + (random() - 0.5) * 28 * (1.2 - t)
        const py = b + length * (t + 0.17 * Math.sin(t * 4)) + random() ** 3 * (19 + level * 1.3)
        c.fillStyle = gold[k % 6]
        c.globalAlpha = light * random() ** 1.5
        dot(c, px, py, 0.5 + random() ** 3 * 1.65)
      }
    }
  }
  for (let j = 0; j < 4; j++) {
    c.beginPath()
    for (let i = 0; i < 1350; i++) {
      const u = i / 1350,
        a = u * Math.PI * 7 + 0.46
      const x = 450 + Math.sin(a) * (44 + u * 258)
      const y = 255 + u * 583 + Math.cos(a) * 27
      if (Math.cos(a) < -0.3) continue
      c.fillStyle = gold[i % 6]
      c.globalAlpha = random() * 0.9
      dot(c, x + random() * 6, y + random() * 7 + j * 2, random() * 2)
      if (i % 50 === 0) star(c, x, y, 6 + random() * 9)
    }
  }
  c.globalAlpha = 1
  for (let i = 0; i < 77; i++) {
    const h = random(),
      x = 450 + (random() - 0.5) * (120 + h * 500),
      y = 287 + 550 * h
    halo(c, x, y, random() * 32 + 9, '#feba6f91')
    star(c, x, y, random() * 14 + 3)
  }
  c.globalCompositeOperation = 'source-over'
  for (const [x, y, r] of [
    [318, 589, 16],
    [542, 490, 12],
    [646, 703, 15],
    [262, 773, 12],
    [383, 398, 9],
    [522, 738, 10],
    [452, 601, 10],
    [391, 802, 16],
  ]) {
    const g = c.createRadialGradient(x - r * 0.36, y - r * 0.48, 1, x, y, r)
    g.addColorStop(0, '#fff3d5')
    g.addColorStop(0.25, '#c54a4f')
    g.addColorStop(0.8, '#631026')
    g.addColorStop(1, '#c88466')
    c.fillStyle = g
    dot(c, x, y, r)
  }
  for (const sign of [-1, 1]) {
    c.save()
    c.translate(450, 256)
    c.scale(sign, 1)
    const g = c.createLinearGradient(0, -27, 15, 32)
    for (const [i, color] of ['#600d29', '#ce4761', '#77132b', '#430f20', '#c5314a', '#72132c'].entries())
      g.addColorStop(i / 5, color)
    c.fillStyle = g
    c.strokeStyle = '#e7b879'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(65, -71, 81, -28, 72, 14)
    c.quadraticCurveTo(68, 41, 0, 0)
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(26, 44, 12, 54, 68, 86)
    c.lineTo(48, 81)
    c.lineTo(47, 101)
    c.quadraticCurveTo(5, 60, 0, 0)
    c.fill()
    c.stroke()
    c.restore()
  }
  c.fillStyle = '#ffda91'
  dot(c, 450, 256, 11)
  star(c, 450, 256, 29)
}
function lettering(c: C, s: string, y: number, size: number, width = 700, italic = false) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = (italic ? 'italic ' : '') + size + 'px Georgia, "Songti SC", "Noto Serif CJK SC", serif'
  c.fillText(s, 450, y, width)
}
function lines(c: C, s: string) {
  const out: string[] = []
  c.font = '32px Georgia, "Songti SC", serif'
  let part = ''
  for (const word of s.split(/(\s+|[\u3000-\u9fff])/)) {
    if (word.includes('\n') || c.measureText(part + word).width > 732) {
      if (part.trim()) out.push(part.trim())
      part = ''
    }
    part += word
  }
  if (part.trim()) out.push(part.trim())
  return out
}
function photo(c: C, img: HTMLCanvasElement, p: Photo, x: number, y: number, size: number, a: number) {
  const ratio = clamp(img.width / img.height, 0.75, 1.36)
  const w = size * Math.min(1, ratio),
    h = size / Math.max(1, ratio)
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.strokeStyle = '#f6d79f'
  c.lineWidth = 1.8
  c.beginPath()
  c.moveTo(-w * 0.36, -h / 2)
  c.lineTo(0, -h / 2 - 54)
  c.lineTo(w * 0.36, -h / 2)
  c.stroke()
  c.fillStyle = '#f4c67d'
  dot(c, 0, -h / 2 - 54, 4)
  c.shadowColor = '#000b'
  c.shadowBlur = 18
  c.shadowOffsetY = 10
  c.fillStyle = p.style === 4 ? '#70182e' : p.style === 3 ? '#c2d5de' : '#fff0cd'
  c.fillRect(-w / 2 - 9, -h / 2 - 9, w + 18, h + 23)
  c.shadowColor = 'transparent'
  c.strokeStyle = '#bb8c46'
  c.strokeRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 14)
  const scale = Math.max(w / img.width, h / img.height)
  c.drawImage(
    img,
    (img.width - w / scale) * p.x,
    (img.height - h / scale) * p.y,
    w / scale,
    h / scale,
    -w / 2,
    -h / 2,
    w,
    h,
  )
  c.restore()
}
export async function artwork(data: Settings) {
  // Prefer the user's own pictures to defaults. The preview shows exactly what will be saved.
  const personal = data.photos.filter((p) => /^(blob:|data:)/.test(p.src))
  const photos = (personal.length ? personal : data.photos).slice(0, 6)
  // Keep only the frame-sized samples while animating, especially for phone originals.
  const images: HTMLCanvasElement[] = []
  for (const p of photos) {
    const img = await picture(p.src)
    const scale = Math.min(1, 860 / Math.max(img.naturalWidth, img.naturalHeight))
    const tile = document.createElement('canvas')
    tile.width = Math.max(1, Math.round(img.naturalWidth * scale))
    tile.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = tile.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, tile.width, tile.height)
    images.push(tile)
  }
  const bg = surface(),
    tree = surface()
  sky(bg)
  pine(tree)
  const random = rng(42)
  const sparks = Array.from({ length: 1500 }, (_, i) => {
    const a = random() * TAU
    const r = 0.79 + random() * 0.21
    return {
      x: 450 + 16 * Math.sin(a) ** 3 * 16 * r,
      y: 526 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 16 * r,
      dx: Math.cos(i * 2.399) * random() * 660,
      dy: Math.sin(i * 2.399) * random() * 660,
      size: 0.5 + random() ** 2 * 2.8,
    }
  })
  const message = lines(bg, wish(data.blessing) || tr('致我爱的人。'))
  const name = data.name.trim()
  return {
    count: photos.length,
    truncated: message.length > 4,
    draw(c: C, t = -1) {
      const video = t >= 0
      const heart = video ? smooth(6.7, 8, t) : 0
      const burst = smooth(10.15, 11.8, t)
      c.save()
      c.setTransform(c.canvas.width / 900, 0, 0, c.canvas.height / 1200, 0, 0)
      c.drawImage(bg.canvas, 0, 0)
      c.globalAlpha = 1 - heart + smooth(11.1, 12, t)
      c.drawImage(tree.canvas, 0, 0)
      const pair = (idx: number, alpha: number) => {
        if (!images.length || alpha <= 0) return
        c.save()
        c.globalAlpha *= alpha
        const swing = video ? 0.047 * Math.sin(t * 1.7) : 0
        const i = (idx * 2) % images.length
        if (images.length === 1) photo(c, images[0], photos[0], 450, 574, 288, -0.035 + swing)
        else {
          const j = (i + 1) % images.length
          photo(c, images[i], photos[i], 333, 487, 213, -0.12 + swing)
          photo(c, images[j], photos[j], 573, 665, 223, 0.106 - swing)
        }
        c.restore()
      }
      const n = Math.ceil(images.length / 2) || 1
      const page = video ? (t * n) / 7 : 0
      const cross = smooth(0.78, 1, page % 1)
      pair(Math.floor(page), 1 - cross)
      pair(Math.floor(page) + 1, cross)
      c.globalAlpha = 1
      c.fillStyle = '#fce7b8'
      c.shadowBlur = 12
      c.shadowColor = '#da8b43a0'
      lettering(c, tr('圣诞快乐'), 151, 72, 630, true)
      c.shadowBlur = 0
      const pulse = 1 + Math.sin(t * 5) * 0.037
      for (const [i, p] of sparks.entries()) {
        if (i < 125) {
          const x = ((p.x * 7 + i * 48) % 824) + 38,
            y = 1104 - ((i * 37 + Math.max(0, t) * 21) % 900)
          c.globalAlpha = 0.57 + 0.39 * Math.sin(i + Math.max(t, 0) * 2)
          star(c, x, y, p.size * 2.15)
        }
        if (heart === 0) continue
        const x = 450 + (p.x - 450) * pulse + p.dx * (1 - heart + burst)
        const y = 526 + (p.y - 526) * pulse + p.dy * (1 - heart + burst) + 80 * burst ** 2
        c.fillStyle = gold[i % 6]
        c.globalAlpha = heart * (1 - burst * 0.97)
        dot(c, x, y, p.size)
      }
      c.globalAlpha = 1
      c.fillStyle = '#f9dc9d'
      if (name) lettering(c, name, 934, 51, 715, true)
      else star(c, 450, 939, 14)
      c.fillStyle = '#fff2d6'
      const shown = message.slice(0, 4)
      if (message.length > 4) shown[3] += '…'
      shown.forEach((s, i) => lettering(c, s, 1046 + (i - (shown.length - 1) / 2) * 42, 32, 725))
      c.strokeStyle = '#cca667'
      c.lineWidth = 1.2
      for (const x of [282, 486]) {
        c.beginPath()
        c.moveTo(x, 1148)
        c.lineTo(x + 132, 1148)
        c.stroke()
      }
      star(c, 450, 1148, 13)
      c.restore()
    },
  }
}
