import { mini } from '../i18n'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Mount } from './mount'
import { Finale } from './finale'
import { Flat } from './flat'
import { Journey, keyOf, same, place, slots, type Selection } from './journey'
import type { Settings } from '../studio'
import type { Compatibility } from '../scenes/compatibility'
import type { World } from '../scenes/world'
import type { Player } from '../core/player'
import { clamp, damp, smooth, polar } from '../utils/math'
import type { Album } from './library'

const mix = T.MathUtils.lerp
const tangent = 2 * Math.tan((35 * Math.PI) / 360)
type Hit = Selection & { x: number; y: number; w: number; h: number }
export class Display {
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(35, 1, 0.08, 90)
  private mounts = new Map<string, Mount>()
  private finale = new Finale()
  private world?: World
  private flat?: Flat
  private env?: T.WebGLRenderTarget
  private turn = 0
  private swing = 0
  private elapsed = 0
  private roll = 0
  private tick = 0
  private currentZoom = 1
  get photoDetail() {
    return smooth(1.02, 1.15, this.currentZoom)
  }
  private nav = 0
  private album?: Album
  private settings?: Settings
  private player: World | Compatibility
  private lastAngle = 0
  hits: Hit[] = []
  hover?: Selection
  zoom = 1
  constructor(
    player: Player,
    private canvas: HTMLCanvasElement,
  ) {
    this.player = player as typeof this.player
    if ('renderer' in player) {
      this.world = player as World
      const light = (c: number, l: number, x: number, y: number, z: number) => {
        const lamp = new T.DirectionalLight(c, l)
        lamp.position.set(x, y, z)
        this.scene.add(lamp)
      }
      light(0xffecd0, 1.94, -1.1, 1.48, 1.34)
      light(0xadcaff, 0.84, 1, 0.01, 1)
      light(0xffd284, 1.9, 1, 1, -1)
    } else this.flat = new Flat()
  }
  restore() {
    this.env?.dispose()
    this.env = undefined
    this.scene.environment = null
  }
  private environment(gl: T.WebGLRenderer) {
    // PMREM always writes a half-float attachment. Keep direct lights
    // on devices limited to the 8-bit render path.
    if (this.env || !this.world?.film.hdr) return
    const room = new RoomEnvironment()
    const pm = new T.PMREMGenerator(gl)
    this.env = pm.fromScene(room, 0.035, 0.1, 100, { size: 64 })
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = 0.82
    pm.dispose()
    room.dispose()
  }
  assign(s: Settings, a: Album) {
    this.reset()
    this.settings = s
    this.album = a
    this.roll = this.elapsed = 0
    this.tick = 1
    this.lastAngle = this.player.angle
    this.turn = this.swing = 0
    if (mini && this.world?.quality === 0 && !this.flat) this.flat = new Flat()
    for (let i = 0; i < 5; i++) this.mount({ kind: 'gift', index: i })
  }
  private mount(item: Selection) {
    const k = keyOf(item)
    let m = this.mounts.get(k)
    if (!m) {
      m = new Mount(item, this.album!, !!this.world && !this.flat)
      this.mounts.set(k, m)
      this.scene.add(m.group)
    }
    return m
  }
  // When paging, bring the newly selected print back to the vacated branch.
  onPage(old: number, next: number) {
    const n = this.album!.plates.length
    const slot = (old - this.roll + n) % n
    this.roll = (next - slot + n) % n
    this.tick = 1
  }
  beginFilm() {
    if (this.world)
      this.finale.start(
        this.settings!,
        this.album!.plates,
        this.hits.filter((x) => x.kind === 'photo'),
        this.canvas.clientWidth,
        this.canvas.clientHeight,
      )
  }
  endFilm() {
    this.finale.stop()
  }
  hit(x: number, y: number, pad = 0) {
    let best: Hit | undefined,
      dist = Infinity
    for (const o of this.hits) {
      const dx = Math.abs(x - o.x) / Math.max(o.w / 2 + pad, 22),
        dy = Math.abs(y - o.y) / Math.max(o.h / 2 + pad, 22)
      if (dx <= 1 && dy <= 1 && dx * dx + dy * dy < dist) {
        best = o
        dist = dx * dx + dy * dy
      }
    }
    return best
  }
  render(j: Journey, dt: number) {
    if (!this.album || !this.settings) return
    this.elapsed += dt
    const { angle, seq } = this.player
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    // In the mini tool keep the same world projection and hit tests when
    // dropping to a composited Canvas ornament layer on slower GPUs.
    if (mini && this.world?.quality === 0 && !this.flat && !j.blocked) {
      for (const m of this.mounts.values()) m.dispose()
      this.mounts.clear()
      this.restore()
      this.flat = new Flat()
    }
    const gl = this.world?.renderer
    const aspect = w / h
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    const n = this.album.plates.length,
      t = seq.clock,
      film = j.phase === 'film',
      f = j.focus
    const visit = smooth(0.22, 0.83, j.opening)
    const bloom = this.player.u.uBackdrop.value
    if (this.flat) {
      if (!this.world) this.canvas.style.filter =
        bloom.y || bloom.x ? 'blur(' + bloom.x * 6 + 'px) brightness(' + (1 - bloom.y) + ')' : ''
      this.flat.begin(w, h, f, bloom.y)
    }
    if (!j.blocked && !this.hover && !this.player.held && seq.stage === 'tree' && n > 6) {
      this.tick += dt
      if (this.tick >= 16) {
        this.tick -= 16
        this.roll = (this.roll + 1) % n
      }
    } else if (j.blocked && this.tick > 15) this.tick = 1
    const pageFade = n <= 6 ? 1 : Math.min(smooth(0, 0.76, this.tick), 1 - smooth(15.24, 16, this.tick))
    const delta = clamp((angle - this.lastAngle) / Math.max(0.008, dt), -4, 4)
    this.lastAngle = angle
    this.turn = damp(this.turn, delta, 7, dt)
    this.swing = damp(this.swing, this.turn, 4.1, dt)
    this.currentZoom = damp(this.currentZoom, this.zoom, 11, dt)
    this.nav = smooth(0, 1, j.slide)
    const lag = this.swing * 0.033
    const movieFade = film ? 1 - smooth(0, 0.62, j.cinema) + smooth(12.4, 13.97, j.cinema) : 1
    const intro = seq.intro ? smooth(4.15, 5.66, seq.elapsed) : 1
    const join = this.player.u.uJoin.value
    const list: Selection[] = [
      ...slots(n, this.roll).map((index) => ({ kind: 'photo' as const, index })),
      ...this.settings.gifts.map((_, index) => ({ kind: 'gift' as const, index })),
    ]
    if (j.previous && !list.some((o) => same(o, j.previous))) list.push(j.previous)
    const keep = new Set(list.map(keyOf))
    for (const [key, m] of this.mounts)
      if (!keep.has(key)) {
        m.dispose()
        this.mounts.delete(key)
      }
    const attract = this.player.u.uAttract.value
    let magnet = 0
    const fresh: Hit[] = []
    this.hits = []
    const candidates = list
      .map((o, i) => {
        const gift = o.kind === 'gift',
          slot = gift ? o.index : i
        const p = place(o.kind, slot % 6, n)
        const az = p.az + angle
        const front = Math.cos(az)
        return { o, p, az, front, slot, gift }
      })
      .sort((a, b) => b.front - a.front)
    for (const { o, p, az, front, slot, gift } of candidates) {
      const selected = same(j.selected, o),
        leaving = same(j.previous, o)
      const active = selected || leaving
      const focus = active ? f : 0
      const m = this.mount(o)
      const hovered = same(o, this.hover) && !j.blocked
      m.hover = damp(m.hover, hovered ? 1 : 0, 10, dt)
      const phi = t * (0.75 + 0.047 * slot) + slot * 4.72 + (gift ? 1 : 0)
      const sway = 0.031 * Math.sin(phi) + 0.012 * Math.sin(2.3 * phi) + lag
      const y = p.y + 0.012 * Math.sin(phi * 0.72)
      const baseRadius = gift ? 1.85 - p.y * 0.34 : 1.64 - 0.444 * p.y
      const radius = baseRadius + m.hover * 0.14
      const anchor = polar(az, radius, y)
      let depth: number, unit: number, py: number
      if ('renderer' in this.player) {
        anchor.applyMatrix4(this.player.camera.matrixWorldInverse)
        depth = -anchor.z
        unit = h / (tangent * depth)
        py = h / 2 - anchor.y * unit
      } else {
        const projection = this.player.projectMount(w, h, anchor.y, anchor.z)
        unit = projection.unit
        py = projection.screenY
        depth = h / (tangent * unit)
      }
      const size = p.size * unit * (1 + 0.13 * m.hover)
      let x = w / 2 + (anchor.x + 0.37 * sway) * unit
      if (gift && this.world && this.player.zoom < 1.18) {
        // Keep the turned lid and hover enlargement in the portrait frame.
        // The clasp still follows the branch. Deliberate zoom releases the edge.
        const margin = Math.min(w / 2, 0.68 * size + 3)
        x = mix(clamp(x, margin, w - margin), x, smooth(1, 1.18, this.player.zoom))
      }
      const face = smooth(0.09, 0.47, front)
      const covers = fresh.some(
        (k) =>
          Math.abs(k.x - x) < 0.54 * (size * m.width + k.w) &&
          Math.abs(k.y - py) < 0.57 * (size * m.height + k.h),
      )
      if (face > 0.16 && !covers) fresh.push({ ...o, x, y: py, w: size * m.width, h: size * m.height })
      const itemFade = intro * (gift ? 1 : pageFade) * smooth(0.06, 0.78, this.elapsed)
      const diss = 1 - smooth(0.57 + 0.06 * Math.sin(3 * slot), 0.99, join)
      const overlay = active ? 1 : 1 - smooth(0, 0.73, f)
      const level = movieFade * itemFade * face * overlay
      const coverage = damp(m.group.userData.visibility ?? (covers ? 0 : 1), covers ? 0 : 1, 16, dt)
      m.group.userData.visibility = coverage
      let alpha = mix(level * (1 - diss) * coverage, 1, focus)
      let dx = 0
      if (j.phase === 'album' && active) {
        dx = j.direction * (leaving ? -this.nav : 1 - this.nav)
        alpha *= leaving ? 1 - smooth(0.05, 0.58, this.nav) : smooth(0.4, 0.95, this.nav)
      }
      const arc = Math.sin(Math.PI * focus)
      const z = mix(depth, 3.85, focus) - 0.36 * arc
      const fit = gift
        ? mix(Math.min(0.42 * h, 0.6 * w), Math.min(0.21 * h, 0.38 * w), visit)
        : Math.min((0.553 * h) / m.height, (0.79 * w) / m.width) * this.currentZoom
      const projected = mix(size, fit, focus)
      const x1 = mix(x, w * 0.5, focus) + arc * w * 0.055 * (x > w / 2 ? -1 : 1) + dx * w * 0.46
      const y1 = mix(py, h * (gift ? 0.5 + 0.31 * visit : mix(0.372, 0.5, smooth(1.15, 1.6, this.currentZoom))), focus) - arc * h * 0.121
      const turn =
        (1 - focus) * (Math.atan2(Math.sin(az), front) * (gift ? 0.48 : 0.54) + 0.07 * Math.sin(phi * 0.63)) +
        focus * (gift ? (0.29 * Math.sin(t * 0.56 + slot) + 0.22) * (1 - smooth(0, 0.54, j.opening)) : 0) +
        dx * 0.74
      const roll = (1 - focus) * sway
      const unitCam = (tangent * z) / h
      m.group.position.set((x1 - w / 2) * unitCam, (h / 2 - y1) * unitCam, -z)
      m.group.rotation.set(
        gift ? (o.index === 4 ? 0.045 : 0.16 + 0.089 * focus) : 0.023 * (1 - focus),
        turn,
        roll,
        'YXZ',
      )
      m.group.scale.setScalar(projected * unitCam * (1 - 0.14 * diss))
      if (hovered && !gift && alpha > 0.48) {
        attract.x = (2 * x1) / w - 1
        attract.y = 1 - (2 * y1) / h
        magnet = 1
      }
      const opened = gift && this.settings.opened.includes(o.index)
      const open = selected ? j.opening : 0
      m.update(alpha, focus, open, opened, t, diss, level * coverage)
      if (this.world && !this.flat) m.attach(this.world, p.az, baseRadius, p.y, p.size)
      const width = projected * m.width,
        height = projected * m.height
      if (this.flat && alpha > 0.002)
        this.flat.draw(
          o.kind,
          o.index,
          gift ? undefined : this.settings.photos[o.index],
          gift ? undefined : this.album.plates[o.index].texture.image,
          x1,
          y1,
          width,
          height,
          -roll,
          alpha,
          m.hover,
          focus,
          open,
          opened,
          t,
        )
      if ((!j.blocked && front > 0.2 && alpha > 0.48 && join > 0.975 && !seq.intro) || selected) {
        this.hits.push({
          ...o,
          x: x1,
          y: y1,
          w: width * (gift ? 1.12 : Math.abs(Math.cos(turn))),
          h: height * (gift ? 1.16 : 1),
        })
      }
    }
    attract.z = damp(attract.z, magnet, 9, dt)
    if (gl) {
      const auto = gl.autoClear,
        map = gl.toneMapping
      try {
        if (!this.flat) this.environment(gl)
        gl.autoClear = false
        gl.toneMapping = T.NoToneMapping
        gl.clearDepth()
        if (!this.flat && (this.hits.length || movieFade > 0.001)) gl.render(this.scene, this.camera)
        if (film) this.finale.render(gl, j.cinema, w, h)
      } finally {
        gl.autoClear = auto
        gl.toneMapping = map
      }
    } else if (film) this.flat?.finale(j.cinema, this.settings, this.album.plates)
  }
  reset() {
    for (const m of this.mounts.values()) m.dispose()
    this.mounts.clear()
    this.hits = []
    this.hover = undefined
    this.album = undefined
    this.settings = undefined
  }
  dispose() {
    this.reset()
    this.finale.dispose()
    this.restore()
    this.flat?.dispose()
  }
}
