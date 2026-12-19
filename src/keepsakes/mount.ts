import type { World } from '../scenes/world'
import { polar } from '../utils/math'
import * as T from 'three'
import { makeGift } from './gifts'
import { makeFrame } from './frames'
import type { Album } from './library'
import type { Selection } from './journey'
import { rng, smooth } from '../utils/math'

function pin() {
  const star = new T.Shape()
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.038 : 0.085,
      a = (k * Math.PI) / 5
    if (k) star.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else star.moveTo(0, r)
  }
  star.closePath()
  const obj = new T.Mesh(
    new T.ExtrudeGeometry(star, { depth: 0.009, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2 }),
    new T.MeshStandardMaterial({ color: 0xffcc6e, roughness: 0.21, metalness: 0.68, emissive: 0xb47616 }),
  )
  obj.position.set(0.36, 0.33, 0.32)
  return obj
}
function thread(top: number, gift: boolean) {
  const metal = new T.MeshStandardMaterial({ color: 0xffd791, metalness: 0.67, roughness: 0.29 })
  const g = new T.Group()
  const rod = new T.Mesh(
    new T.CylinderGeometry(gift ? 0.007 : 0.005, gift ? 0.006 : 0.005, 1, 6),
    new T.MeshBasicMaterial({ color: 0xe9be74, transparent: true, opacity: 0.69 }),
  )
  const hook = new T.Mesh(new T.TorusGeometry(0.026, 0.006, 6, 12), metal)
  hook.position.set(0, top + 0.01, 0)
  const clasp = new T.Mesh(new T.OctahedronGeometry(0.036), new T.MeshBasicMaterial({ color: 0xffe6ad }))
  g.add(rod, hook, clasp)
  return g
}
const axis = new T.Vector3(0, 1, 0)
// Select a real twig once at mount time. The world-space clasp stays on its
// branch while the lower anchor follows the swinging keepsake.
function twig(world: World, az: number, r: number, y: number) {
  const attr = world.tree.geometry.attributes.position,
    kind = world.tree.geometry.attributes.params
  const ideal = polar(az, r, y),
    v = new T.Vector3(),
    best = ideal.clone()
  let score = Infinity
  for (let i = 0; i < Math.min(33500, attr.count); i += 2) {
    if (kind.getZ(i) !== 1) continue
    v.fromBufferAttribute(attr, i)
    const d = v.distanceToSquared(ideal) + 2 * (ideal.y - v.y) ** 2
    if (d < score) {
      score = d
      best.copy(v)
    }
  }
  return best
}
// Sample the footprint of each object. The same points follow its animated
// transform and leave the silhouette tangentially, in either time direction.
function dust(w: number, h: number, seed: number) {
  const r = rng(223 + seed),
    geo = new T.BufferGeometry(),
    points = []
  for (let i = 0; i < 650; i++) {
    let x = r() - 0.5,
      y = r() - 0.5
    if (i % 4 === 0) x = Math.sign(x) * 0.5
    if (i % 4 === 1) y = Math.sign(y) * 0.5
    points.push(w * x, h * y, r())
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const m = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, scatter: { value: 0 }, orbit: { value: 0 }, brightness: { value: 0 } },
    vertexShader: `
    uniform float clock,scatter,orbit,brightness;
    varying float intensity;
    void main(){
      float seed=position.z, a=seed*183.2;
      vec3 p=vec3(position.xy,.02);
      float progress=scatter*(.4+.95*seed);
      p+=progress*vec3(2.3*cos(a+progress),.8+position.y*3.+sin(a*1.1),2.3*sin(a+progress));
      float phi=clock*.62+a;
      vec3 track=vec3(cos(phi)*(.82+.18*seed),sin(phi)*.21+cos(phi)*.31*sign(position.x),sin(phi)*.8);
      float o=step(.001,orbit);
      p=mix(p,track+vec3(.024*sin(a*47.),.034*cos(a*8.),0.),o);
      intensity=mix(sin(3.14159*scatter)*brightness,orbit*.76,o)*(.63+.37*cos(clock*2.67+a));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=(1.+3.7*seed*seed)*(1.+o*.3);
    }`,
    fragmentShader: `varying float intensity;void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(1.,.79,.4,intensity*exp(-14.*dot(p,p)));}`,
  })
  const d = new T.Points(geo, m)
  d.frustumCulled = false
  return d
}
export class Mount {
  group = new T.Group()
  width = 1
  height = 1
  hover = 0
  private model?: ReturnType<typeof makeGift> | ReturnType<typeof makeFrame>
  private hook?: T.Group
  private star?: ReturnType<typeof pin>
  private dust?: ReturnType<typeof dust>
  private surfaces = new Map<T.Material, { opacity: number; transparent: boolean }>()
  private twig?: T.Vector3
  private pose = NaN
  private tip = new T.Vector3()
  attach(world: World, az: number, r: number, y: number, size: number) {
    if (!this.hook?.visible || !this.group.visible) return
    const [rod, hook, clasp] = this.hook.children
    if (!this.twig || this.pose !== az) {
      this.pose = az
      const height = y + (hook.position.y + 0.145) * size
      this.twig = twig(world, az, Math.min(r - 0.41, Math.max(0.31, 1.27 - height * 0.405)), height)
    }
    this.group.updateMatrix()
    const end = this.tip
      .copy(this.twig)
      .applyMatrix4(world.root.matrixWorld)
      .applyMatrix4(world.camera.matrixWorldInverse)
    end
      .sub(this.group.position)
      .applyQuaternion(this.group.quaternion.clone().invert())
      .divideScalar(this.group.scale.x)
    clasp.position.copy(end)
    rod.position.lerpVectors(hook.position, end, 0.5)
    end.sub(hook.position)
    rod.scale.y = end.length()
    rod.quaternion.setFromUnitVectors(axis, end.normalize())
  }
  private embedded?: T.Texture
  constructor(
    public item: Selection,
    album: Album,
    webgl: boolean,
  ) {
    const i = item.index,
      gift = item.kind === 'gift'
    if (gift) {
      this.width = [0.94, 1, 0.94, 0.68, 1][i]
      this.height = [0.94, 0.72, 0.69, 1.08, 0.65][i]
      if (webgl) this.model = makeGift(i)
    } else {
      const plate = album.plates[i]
      this.embedded = plate.texture
      if (webgl) {
        const f = makeFrame(album.photos[i], plate.texture, plate.aspect)
        this.model = f
        this.width = f.width
        this.height = f.height
      } else {
        this.width = Math.max(0.56, Math.min(1, plate.aspect))
        this.height = Math.max(1 / 1.88, Math.min(1, 1 / plate.aspect))
      }
    }
    if (!this.model) return
    this.group.add(this.model.group)
    this.hook = thread(gift ? [0.34, 0.3, 0.27, 0.384, 0.31][i] : this.height / 2 + 0.31, gift)
    this.group.add(this.hook)
    if (gift) {
      this.star = pin()
      this.group.add(this.star)
    }
    this.group.traverse((obj) => {
      if (!(obj instanceof T.Mesh || obj instanceof T.Points)) return
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        this.surfaces.set(m, { opacity: m.opacity, transparent: m.transparent })
      }
    })
    this.dust = dust(this.width, this.height, i)
    this.group.add(this.dust)
  }
  update(
    alpha: number,
    focus: number,
    open: number,
    opened: boolean,
    t: number,
    scatter: number,
    face: number,
  ) {
    if (!this.model || !this.dust) return
    const gift = this.item.kind === 'gift'
    const orbit = gift ? Math.max(0.57 * this.hover, focus) * (1 - smooth(0.04, 0.52, open)) : 0
    this.dust.visible = orbit > 0.002 || (scatter > 0 && scatter < 1 && face > 0.001)
    this.group.visible = alpha > 0.003 || this.dust.visible
    if (!this.group.visible) return
    const u = this.dust.material.uniforms
    u.scatter.value = scatter
    u.brightness.value = face
    u.clock.value = t
    u.orbit.value = orbit * alpha
    this.model.group.visible = this.hook!.visible = alpha > 0.003
    this.hook!.scale.setScalar(1 - smooth(0, 0.12, focus))
    this.hook!.visible = this.hook!.visible && focus < 0.12
    if (this.star) {
      this.star.visible = alpha > 0.003 && opened && focus < 0.35
      this.star.scale.setScalar((1 - smooth(0, 0.35, focus)) * (1 + 0.13 * Math.sin(t * 2.4)))
    }
    if (!this.model.group.visible) return
    if (gift) (this.model as ReturnType<typeof makeGift>).update(open, t)
    else (this.model as ReturnType<typeof makeFrame>).update(this.hover, focus, t)
    for (const [mat, base] of this.surfaces) {
      if (mat instanceof T.ShaderMaterial) {
        if (mat.uniforms.uOpacity) mat.uniforms.uOpacity.value = alpha
        continue
      }
      const translucent = base.transparent || alpha < 0.996
      if (mat.transparent !== translucent) {
        mat.transparent = translucent
        mat.needsUpdate = true
      }
      mat.opacity = base.opacity * alpha
    }
  }
  dispose() {
    this.group.removeFromParent()
    const all = new Set<T.Texture>()
    this.group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) o.geometry.dispose()
    })
    for (const m of this.surfaces.keys()) {
      for (const a of Object.values(m)) if (a instanceof T.Texture && a !== this.embedded) all.add(a)
      m.dispose()
    }
    all.forEach((tex) => tex.dispose())
    this.dust?.material.dispose()
    this.surfaces.clear()
    this.group.clear()
  }
}
