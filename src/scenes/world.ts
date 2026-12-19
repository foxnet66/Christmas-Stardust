import { extensions } from '../core/extensions'
import { Finery } from '../decorations/atelier'
import { Trails } from '../effects/trails'
import { ribbons } from '../decorations/ribbons'
import * as T from 'three'
import { Sequence, type Cue } from '../core/sequence'
import { uniforms } from '../core/uniforms'
import { pine, universe } from '../particles/lights'
import { Film } from '../effects/film'
import { MAX_SPARKS } from '../particles/grove'
import { damp, clamp } from '../utils/math'

export class World {
  readonly u = uniforms()
  readonly trails = new Trails(this.u)
  readonly finery = new Finery(this.u)
  readonly silk = ribbons(this.u)
  readonly scene = new T.Scene()
  readonly root = new T.Group()
  readonly camera = new T.PerspectiveCamera(35, 1, 0.1, 90)
  readonly renderer: T.WebGLRenderer
  readonly film: Film
  readonly tree = pine(this.u)
  readonly seq: Sequence
  readonly anchor = new T.Vector3()
  yaw = 0
  tilt = 0
  angle = 0
  speed = 0
  pitch = 0
  idle = 0
  zoom = 1
  wantedZoom = 1
  quality = 2
  width = 0
  height = 0
  scale = 1
  held = false
  mobile = false
  constructor(canvas: HTMLCanvasElement, cue?: (x: Cue) => void) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.info.autoReset = false
    this.film = new Film(this.renderer, this.u)
    this.seq = new Sequence(this.u, cue)
    this.scene.add(this.root, universe(this.u))
    this.root.add(this.tree, this.finery.group, this.trails.points, this.silk)
    for (const plug of extensions) plug.mount?.(this.root, this.camera)
  }
  size(w: number, h: number, dpr: number, tier = 2, mobile = false) {
    this.quality = tier
    this.mobile = mobile
    this.width = w
    this.height = h
    this.scale = Math.min(dpr, [1, 1.48, 2.4][tier], Math.sqrt([0.65e6, 1.38e6, 3.3e6][tier] / (w * h)))
    const x = Math.round(w * this.scale),
      y = Math.round(h * this.scale)
    this.camera.aspect = this.u.uAspect.value = x / y
    this.u.uScreen.value.set(x, y)
    if (this.renderer.domElement.width !== x || this.renderer.domElement.height !== y)
      this.renderer.setSize(x, y, false)
    this.film.size(x, y, tier)
    if (!this.u.uDensity.value || this.seq.clock < 0.1) this.u.uDensity.value = this.density()
  }
  density() {
    return (this.mobile ? [34000, 69000, 106000] : [64000, 108000, MAX_SPARKS])[this.quality] / MAX_SPARKS
  }
  replay() {
    this.seq.replay()
    this.trails.reset()
    this.angle = this.yaw = this.speed = this.tilt = this.pitch = this.idle = 0
    this.zoom = this.wantedZoom = 1
  }
  frame(dt: number) {
    this.seq.update(dt)
    this.idle += dt
    const { camera, seq, u, root } = this
    const t = seq.clock
    if (!this.held) {
      this.yaw += (this.speed * (1 - Math.exp(-3.3 * dt))) / 3.3
      this.speed *= Math.exp(-3.3 * dt)
      if (this.idle > 3 && !seq.intro) this.yaw += dt * 0.055
    }
    this.angle = damp(this.angle, this.yaw, 13, dt)
    this.pitch = damp(this.pitch, this.tilt, 8, dt)
    this.zoom = damp(this.zoom, this.wantedZoom, 8, dt)
    root.rotation.y = this.angle
    const height = (Math.max(8.45, 5.92 / camera.aspect) * seq.dolly) / this.zoom
    const dist = height / (2 * Math.tan((camera.fov * Math.PI) / 360))
    const pitch = 0.084 + this.pitch + 0.006 * Math.cos(0.31 * t)
    camera.position.set(0.065 * Math.sin(0.24 * t), dist * Math.sin(pitch) - 0.09, dist * Math.cos(pitch))
    camera.lookAt(0, -0.09, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    this.anchor.set(0, -3.24, 0).project(camera)
    u.uBase.value.set(this.anchor.x * 0.5 + 0.5, this.anchor.y * 0.5 + 0.5)
    u.uEye.value.copy(camera.position)
    u.uRange.value = dist
    this.film.height.value = height
    u.uSize.value = Math.pow(u.uScreen.value.y / 900, 0.82) * Math.pow(dist / 12.8, 0.18)
    u.uDensity.value = damp(u.uDensity.value, this.density(), 3, dt)
    u.uGain.value = clamp(Math.pow(1 / u.uDensity.value, 0.64), 1, 2.95)
    this.tree.geometry.setDrawRange(0, Math.ceil(u.uDensity.value * MAX_SPARKS))
    u.uPointer.value.z *= Math.exp(-dt * 2.9)
    this.silk.visible = u.uRibbon.value > 0.0001
    this.finery.update(this.renderer, this.tree)
    this.film.paint(this.scene, camera)
  }
  restore() {
    this.finery.restore()
    this.renderer.info.autoReset = false
  }
  dispose() {
    this.seq.dispose()
    this.finery.dispose()
    const materials = new Set<T.Material>(),
      geo = new Set<T.BufferGeometry>()
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        geo.add(o.geometry)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
        if (o instanceof T.InstancedMesh) o.dispose()
      }
    })
    materials.forEach((m) => m.dispose())
    geo.forEach((g) => g.dispose())
    this.scene.clear()
    this.film.dispose()
    this.renderer.dispose()
  }
}
