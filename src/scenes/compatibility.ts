import { uniforms } from '../core/uniforms'
import { Sequence, type Cue } from '../core/sequence'
import type { Player } from '../core/player'
import { clamp, damp, rng, smooth, TAU } from '../utils/math'
import { levels } from '../particles/grove'

// Both Canvas layers share the same perspective and tilt. Allow room
// for the hanging envelope at the edges and when viewed from above.
export function canvasUnit(w: number, h: number, tilt: number, zoom: number, dolly: number) {
  const height = Math.max(8.45, 6.95 + 7 * tilt)
  return (Math.min(h / height, w / 6.6) * zoom) / dolly
}
export function canvasPerspective(z: number) {
  return 13 / (13 - z)
}
export function canvasHeight(y: number, z: number, tilt: number) {
  return y - z * (0.082 + tilt)
}

type Paint = CanvasRenderingContext2D
const random = rng(3845)
function plate(w: number, h: number, draw: (c: Paint) => void) {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  draw(a.getContext('2d')!)
  return a
}
function mist(c: Paint, x: number, y: number, r: number, tint: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'rgba(' + tint + ',' + alpha + ')')
  g.addColorStop(0.32, 'rgba(' + tint + ',' + alpha * 0.28 + ')')
  g.addColorStop(1, 'rgba(' + tint + ',0)')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function flare(c: Paint, x: number, y: number, r: number) {
  mist(c, x, y, 1.27 * r, '255,187,83', 0.39)
  c.fillStyle = '#fff6d6'
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.12,
      rad = i % 2 ? r * 0.074 : r
    c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad)
  }
  c.fill()
}
function spray() {
  return plate(80, 80, (c) => {
    mist(c, 40, 40, 37, '255,166,58', 0.033)
    for (let i = 0; i < 83; i++) {
      const angle = random() * TAU,
        r = random() ** 0.75 * 38,
        d = 0.65 + random() ** 4 * 1.85
      c.fillStyle = random() > 0.6 ? '#ffe6ac' : '#eaa048'
      c.globalAlpha = 0.5 + 0.49 * random()
      c.fillRect(40 + r * Math.cos(angle), 40 + r * Math.sin(angle), d, d)
    }
  })
}
function bow(c: Paint, x: number, y: number, w: number, turn: number) {
  c.save()
  c.translate(x, y)
  c.scale(w * (0.24 + 0.76 * Math.abs(Math.cos(turn))), w)
  c.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 2; i++) {
    c.scale(-1, 1)
    const grad = c.createLinearGradient(0.15, -0.19, 0.29, 0.29)
    for (const [index, tone] of [
      '#400819',
      '#b53c53',
      '#640721',
      '#9a1b33',
      '#400518',
      '#aa2f48',
      '#451024',
    ].entries())
      grad.addColorStop(index / 6, tone)
    c.strokeStyle = '#f6ce83'
    c.fillStyle = grad
    c.lineWidth = 0.009
    c.beginPath()
    c.moveTo(0.01, 0.03)
    c.bezierCurveTo(0.29, 0.36, 0.67, 0.35, 0.33, 0.91)
    c.lineTo(0.5, 0.84)
    c.lineTo(0.69, 0.95)
    c.bezierCurveTo(0.46, 0.41, 0.95, 0.47, 0.01, -0.1)
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(0, -0.04)
    c.bezierCurveTo(0.85, -0.72, 0.68, -0.43, 0.65, 0.1)
    c.bezierCurveTo(0.58, 0.29, 0.41, 0.065, 0.02, 0.09)
    c.closePath()
    c.fill()
    c.stroke()
  }
  c.fillStyle = '#ffe093'
  c.beginPath()
  c.arc(0, 0, 0.108, 0, TAU)
  c.fill()
  flare(c, 0, 0, 0.27)
  c.restore()
}
// Only when WebGL2 is absent. A sparse set of projected branch clusters
// reuses tiny, procedurally speckled brushes. No prerendered tree or movie.
export class Compatibility implements Player {
  u = uniforms()
  seq: Sequence
  yaw = 0
  tilt = 0
  angle = 0
  speed = 0
  idle = 0
  zoom = 1
  wantedZoom = 1
  held = false
  private c: Paint
  private clusters: { x: number; y: number; z: number; a: number; s: number; b: number; d: number }[] = []
  private sprites = Array.from({ length: 16 }, spray)
  private sky?: HTMLCanvasElement
  private trace: { x: number; y: number; t: number }[] = []
  trails = {
    move: (x: number, y: number) => {
      this.trace.push({ x, y, t: this.seq.clock })
      this.u.uPointer.value.set(x, y, 1)
      if (this.trace.length > 48) this.trace.shift()
    },
  }
  constructor(
    private canvas: HTMLCanvasElement,
    cue: (x: Cue) => void,
  ) {
    this.seq = new Sequence(this.u, cue)
    this.c = canvas.getContext('2d', { alpha: false })!
    for (const [idx, L] of levels.entries())
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < L.count; k++)
          for (let j = 0; j < 11; j++) {
            const h = (j + random()) / 11,
              ang = (TAU * (k + row * 0.44 + 0.112 * idx + random() * 0.29)) / L.count + 0.16 * h
            const r = L.reach * (1 - 0.17 * row) * h
            this.clusters.push({
              x: Math.sin(ang) * r,
              y: L.a + row * 0.33 - L.fall * h ** 1.35 + (random() - 0.42) * 0.22,
              z: Math.cos(ang) * r,
              a: random() * TAU,
              b: random(),
              s: random(),
              d: random() ** 0.76 * 11,
            })
          }
      }
  }
  size(w: number, h: number, dpr: number) {
    const f = Math.min(1.65, dpr, Math.sqrt(2.1e6 / (w * h)))
    const a = (this.canvas.width = Math.round(w * f)),
      b = (this.canvas.height = Math.round(h * f))
    this.sky = plate(a, b, (c) => {
      c.fillStyle = '#020510'
      c.fillRect(0, 0, a, b)
      mist(c, a * 0.5, b * 0.43, b * 0.86, '31,55,106', 0.85)
      for (let i = 0; i < 29; i++) {
        const x = random() * a
        mist(
          c,
          x,
          0.56 * b - (x - a * 0.5) * 0.46 + (0.5 - random()) * b * 0.42,
          b * (0.09 + random() * 0.25),
          '42,75,150',
          0.14,
        )
      }
      for (let i = 0; i < 2700; i++) {
        c.fillStyle = random() > 0.5 ? '#fff1ca' : '#95b4f4'
        c.globalAlpha = random() ** 2 * 0.68
        const d = 0.47 + random() * 1.14
        c.fillRect(random() * a, random() * b, d, d)
      }
    })
  }
  projectMount(w: number, h: number, y: number, z: number) {
    const unit = canvasUnit(w, h, this.tilt, this.zoom, this.seq.dolly) * canvasPerspective(z)
    return { unit, screenY: h * 0.49 - canvasHeight(y, z, this.tilt) * unit }
  }
  replay() {
    this.seq.replay()
    this.angle = this.speed = this.tilt = this.yaw = this.idle = 0
    this.zoom = this.wantedZoom = 1
    this.trace = []
  }
  frame(dt: number) {
    this.seq.update(dt)
    this.idle += dt
    if (!this.held) {
      this.yaw += this.speed * dt
      this.speed *= Math.exp(-3.3 * dt)
      if (this.idle > 3 && !this.seq.intro) this.yaw += 0.055 * dt
    }
    this.angle = damp(this.angle, this.yaw, 13, dt)
    this.zoom = damp(this.zoom, this.wantedZoom, 8, dt)
    const c = this.c,
      w = this.canvas.width,
      h = this.canvas.height,
      ox = w / 2,
      oy = h * 0.49
    const unit = canvasUnit(w, h, this.tilt, this.zoom, this.seq.dolly)
    const u = this.u,
      t = this.seq.clock,
      o = this.seq.elapsed,
      join = u.uJoin.value
    const floor = oy + unit * 3.24,
      theta = this.angle,
      s = Math.sin(theta),
      q = Math.cos(theta)
    const flash = t - u.uFlash.value
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    c.drawImage(this.sky!, 0, 0)
    c.globalCompositeOperation = 'lighter'
    c.save()
    c.translate(ox, floor)
    c.scale(1, 0.24)
    c.globalAlpha = smooth(0, 0.44, join)
    mist(c, 0, 0, 3.41 * unit, '247,148,40', 0.56)
    for (let j = 0; j < 910; j++) {
      const r = (0.54 + 3.74 * Math.abs(Math.sin(235.14 * j))) * unit,
        a = 3 * j + t * 0.097
      c.globalAlpha = join * (0.36 + 0.27 * Math.sin(j * 0.44 + t))
      c.fillStyle = '#e9a258'
      c.fillRect(r * Math.cos(a), r * Math.sin(a), 1 + (j % 3), 4)
    }
    if (flash < 1.94) {
      c.globalAlpha = 1 - smooth(0.51, 1.94, flash)
      c.strokeStyle = '#f9c273'
      c.shadowColor = '#dfa04a'
      c.shadowBlur = 14
      c.lineWidth = 0.022 * unit
      c.beginPath()
      c.arc(0, 0, unit * 3.3 * flash, 0, TAU)
      c.stroke()
    }
    c.restore()
    const ripple = t - u.uClick.value.z
    const px = ox * (1 + u.uPointer.value.x),
      py = h * 0.5 * (1 - u.uPointer.value.y)
    u.uPointer.value.z *= Math.exp(-3 * dt)
    for (let j = 0; j < this.clusters.length; j++) {
      const p = this.clusters[j],
        a = p.a + 0.018 * t
      const k = smooth(0, 0.32, join - (0.54 * (p.y + 2.9)) / 6 - p.b * 0.112)
      const arc = a + u.uSwirl.value * (t * 1.26 + 0.51 * p.d) + k * 4.6
      const z = (p.z * q - p.x * s) * k
      const scale = unit * canvasPerspective(z)
      const dx = (p.x * q + p.z * s) * k + p.d * Math.cos(arc) * (1 - k)
      const dy =
        canvasHeight(p.y, z, this.tilt) * k +
        p.d * Math.sin(arc) * (0.65 - 0.29 * u.uSwirl.value) * (1 - k)
      let x = ox + dx * scale,
        y = oy - dy * scale
      const push =
        0.16 * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (unit * unit * 0.53)) * u.uPointer.value.z
      x += (x - px) * push
      y += (y - py) * push
      const bright = 0.57 + 0.37 * Math.sin(p.a * 153 + t * (1.13 + p.s * 2.7))
      const size = (0.36 + 0.38 * p.b + 0.45 * (1 - k)) * scale
      c.globalAlpha = clamp(bright * (0.4 + 0.36 * k + 0.26 * z), 0.035, 0.95)
      if (x > -size && x < w + size && y > -size && y < h + size)
        c.drawImage(this.sprites[j % 16], x - size * 0.5, y - size * 0.5, size, size)
      if (j % 29 === 0) {
        c.globalAlpha = bright
        flare(c, x, y, scale * (0.037 + 0.17 * bright * bright))
      }
    }
    for (let i = 0; i < 21 && u.uRibbon.value > 0; i++) {
      const a = i * 2.4 + theta,
        z = Math.cos(a)
      if (z < -0.27) continue
      const y = -2.11 + i * 0.216,
        rr = 2.02 - 0.074 * i
      const x = ox + Math.sin(a) * unit * rr,
        py = oy - unit * y + 0.16 * unit * z
      const rad = (0.143 - 0.0031 * i) * unit * u.uRibbon.value
      const gradient = c.createRadialGradient(x - rad * 0.31, py - rad * 0.49, 0, x, py, rad)
      gradient.addColorStop(0, '#ffebcd')
      gradient.addColorStop(0.2, i % 2 ? '#df5563' : '#eab669')
      gradient.addColorStop(0.72, i % 2 ? '#640e21' : '#8d501a')
      gradient.addColorStop(1, '#f6c08b')
      c.globalAlpha = 0.93
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = gradient
      c.beginPath()
      c.arc(x, py, rad, 0, TAU)
      c.fill()
    }
    c.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 540 * u.uRibbon.value; i++) {
        const a = i / 540,
          b = TAU * (a * 2.04 - 0.096) + j * Math.PI + theta
        const z = Math.cos(b),
          r = 2.65 - 2.43 * a
        if (z < -0.48) continue
        const x = ox + unit * r * Math.sin(b),
          y = oy + unit * (2.63 - 5.43 * a + 0.15 * r * z + 0.075 * Math.sin(a * 13))
        c.globalAlpha = 0.71 * smooth(-0.48, 0.5, z)
        c.fillStyle = '#ffc166'
        for (let n = -2; n <= 2; n++)
          c.fillRect(
            x,
            y + unit * 0.032 * n * Math.sin(a * 15) + Math.sin(n + i) * 0.41,
            unit * 0.032,
            unit * 0.013,
          )
        if (i % 11 === 0) flare(c, x, y, unit * (0.05 + 0.03 * Math.sin(i + t)))
      }
    if (u.uBow.value > 0.01) {
      c.globalAlpha = 1
      bow(c, ox, oy - 2.99 * unit, unit * u.uBow.value, theta)
    }
    if (o < 2.65) {
      for (let i = 0; i < 100; i++) {
        const v = o - i * 0.005
        const x = ox + unit * (v < 1 ? -4.4 + 7.49 * v : 3.09 * Math.cos(4.75 * (v - 1)))
        const y = oy + unit * (v < 1 ? -2.76 + 3.61 * v : 0.85 * Math.cos((v - 1) * 4.75))
        c.globalAlpha = (1 - i / 100) * (1 - smooth(2, 2.65, o)) * 0.96
        flare(c, x, y, unit * (i === 0 ? 0.67 : 0.076))
      }
    }
    if (ripple < 1.15) {
      c.globalAlpha = 1 - ripple / 1.15
      c.strokeStyle = '#ffde98'
      c.lineWidth = 1
      c.beginPath()
      c.arc(ox * (1 + u.uClick.value.x), h * 0.5 * (1 - u.uClick.value.y), ripple * h * 0.42, 0, TAU)
      c.stroke()
    }
    for (const dot of this.trace) {
      c.globalAlpha = clamp(1 - (t - dot.t) * 1.9)
      if (c.globalAlpha > 0.001)
        flare(c, ox * (1 + dot.x), h * 0.5 * (1 - dot.y), unit * 0.14 * c.globalAlpha)
    }
  }
  dispose() {
    this.seq.dispose()
    this.sprites = []
    this.clusters = []
    this.sky = undefined
  }
}
