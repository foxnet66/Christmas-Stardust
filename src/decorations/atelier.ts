import { mini } from '../i18n'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Shared } from '../core/uniforms'
import { rng, polar, TAU, clamp } from '../utils/math'
import common from '../shaders/common.glsl?raw'
import clothVertex from '../shaders/satin.vert.glsl?raw'
import clothFragment from '../shaders/satin.frag.glsl?raw'
import ballVertex from '../shaders/jewel.vert.glsl?raw'
import ballFragment from '../shaders/jewel.frag.glsl?raw'
import shed from '../shaders/shed.vert.glsl?raw'
import { lightCloud } from '../particles/lights'

type Surface = (u: number, v: number) => T.Vector3
const knotY = 2.975
function sheet(f: Surface, cols = mini ? 44 : 72, rows = mini ? 16 : 26) {
  const geo = new T.BufferGeometry()
  const p: number[] = [],
    t: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const u = i / cols,
        v = j / rows,
        id = p.length / 3
      const point = f(u, v),
        axis = f(Math.min(1, u + 0.002), v)
          .sub(f(Math.max(0, u - 0.002), v))
          .normalize()
      p.push(...point.toArray())
      t.push(...axis.toArray())
      uv.push(u, v)
      if (i < cols && j < rows)
        index.push(id, id + rows + 1, id + 1, id + 1, id + rows + 1, id + rows + 2)
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('ribbonAxis', new T.Float32BufferAttribute(t, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
function loop(s: number): Surface {
  return (u, v) => {
    const theta = Math.PI * u,
      k = Math.sin(theta),
      a = v * 2 - 1
    const pinch = Math.sin(7.7 * a + 0.43 * s + 0.72 * theta) * (0.032 - 0.019 * k)
    const x = 0.056 + (0.6 + 0.031 * s) * k + 0.045 * a * k - 0.032 * a * a * k
    const y = 0.137 * k + 0.045 * Math.sin(2 * theta) + (0.093 + 0.162 * k) * a + 0.019 * s * k
    const z = 0.207 * Math.sin(2 * theta) + pinch + 0.112 * k * a + 0.041 * Math.cos(a * 3.1) * k
    return new T.Vector3(x * s, y, z)
  }
}
function tail(s: number): Surface {
  return (u, v) => {
    const a = v * 2 - 1,
      w = 0.112 + 0.041 * u
    const swing = u * (0.58 + 0.027 * s) + 0.11 * Math.sin(u * 5) - 0.032 * Math.sin(u * 9.8)
    const turn = Math.cos(u * 5.62 + s * 0.6)
    return new T.Vector3(
      s * (0.04 + swing + w * a * (0.74 + 0.33 * turn)),
      -0.025 - u * (0.9 + 0.063 * s) + w * a * 0.41 + 0.091 * (1 - Math.abs(a)) * u ** 8,
      0.011 +
        u * 0.39 +
        Math.sin(u * 6.21 + 0.27 * s) * 0.118 -
        w * a * Math.sin(4.9 * u + s * 0.42) +
        Math.sin(6 * a) * 0.018,
    )
  }
}
function flavor(g: T.BufferGeometry, kind: number) {
  g.setAttribute(
    'flavor',
    new T.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(kind), 1),
  )
  return g
}
export class Finery {
  bow = new T.Group()
  group = new T.Group()
  probe = new T.WebGLCubeRenderTarget(96, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private seen = false
  private camera = new T.CubeCamera(0.04, 54, this.probe)
  private glass: T.InstancedMesh
  private caps: T.InstancedMesh
  private dust: T.Points
  constructor(private u: Shared) {
    const cloth = new T.ShaderMaterial({
      uniforms: { ...u },
      vertexShader: common + clothVertex,
      fragmentShader: common + clothFragment,
      side: T.DoubleSide,
    })
    const cuts = [sheet(loop(1)), sheet(loop(-1)), sheet(tail(1)), sheet(tail(-1))]
    cuts.push(
      sheet(
        (u, v) => {
          const a = TAU * u,
            w = 1 + 0.09 * Math.cos(v * Math.PI * 4)
          return new T.Vector3(0.133 * Math.cos(a) * w, (v - 0.5) * 0.274, 0.169 * Math.sin(a) * w)
        },
        40,
        22,
      ),
    )
    const fabric = mergeGeometries(cuts)
    cuts.forEach((c) => c.dispose())
    const satin = new T.Mesh(fabric, cloth)
    const jewels = new T.ShaderMaterial({
      uniforms: { ...u, probe: { value: this.probe.texture } },
      vertexShader: common + ballVertex,
      fragmentShader: common + ballFragment,
    })
    this.bow.add(satin)
    for (const s of [-1, 1]) {
      const mount = new T.Mesh(flavor(new T.TorusGeometry(0.098, 0.014, 10, 40), 1), jewels)
      mount.position.z = 0.159 * s
      const gem = new T.Mesh(flavor(new T.IcosahedronGeometry(0.095, 0), 2), jewels)
      gem.position.z = 0.176 * s
      this.bow.add(mount, gem)
    }
    this.bow.position.y = knotY
    this.group.add(this.bow)
    // Four rings with a phase offset. Each ball has a fluted metal ferrule.
    const r = rng(8851),
      transforms: T.Matrix4[] = [],
      materials: number[] = []
    const p: number[] = [],
      data: number[] = []
    for (const [i, count] of [7, 6, 5, 3].entries()) {
      for (let j = 0; j < count; j++) {
        const a = (TAU * (j + (i % 2 ? 0.084 : 0.58) + (r() - 0.5) * 0.21)) / count
        const y = -2.12 + 1.14 * i + (r() - 0.5) * 0.62
        const radius = 1.91 - 0.435 * i + (r() - 0.5) * 0.16
        const xyz = polar(a, radius, y)
        const scale = (0.09 + 0.066 * r()) * (1 - 0.121 * i)
        transforms.push(new T.Matrix4().makeScale(scale, scale, scale).setPosition(xyz))
        materials.push((i + j) % 2 === 0 ? 0 : 1)
        for (let k = 0; k < 90; k++) {
          const m = polar(r() * TAU, scale, 0),
            phi = Math.acos(2 * r() - 1)
          m.multiplyScalar(Math.sin(phi))
          m.y = scale * Math.cos(phi)
          p.push(...m.add(xyz).toArray())
          data.push(r(), r(), (i + j) % 2 === 0 ? 1 : 0, 0)
        }
      }
    }
    const orb = new T.SphereGeometry(1, mini ? 18 : 28, mini ? 12 : 18)
    orb.setAttribute('flavor', new T.InstancedBufferAttribute(new Float32Array(materials), 1))
    this.glass = new T.InstancedMesh(orb, jewels, transforms.length)
    this.caps = new T.InstancedMesh(
      flavor(new T.CylinderGeometry(0.16, 0.21, 0.23, 12).translate(0, 1.038, 0), 1),
      jewels,
      transforms.length,
    )
    transforms.forEach((m, i) => {
      this.glass.setMatrixAt(i, m)
      this.caps.setMatrixAt(i, m)
    })
    const coord = fabric.getAttribute('position')
    for (let j = 0; j < 2400; j++) {
      const i = Math.floor(r() * coord.count)
      p.push(coord.getX(i), coord.getY(i) + knotY, coord.getZ(i))
      data.push(r(), r(), r(), 1)
    }
    this.dust = lightCloud(u, shed, { position: new Float32Array(p), seed: new Float32Array(data) })
    this.group.add(this.glass, this.caps, this.dust)
  }
  update(renderer: T.WebGLRenderer, tree: T.Points) {
    const { u, bow } = this
    // A local six-face probe samples real emissive branches. Capture just once,
    // amortizing reflections without re-rendering the full scene each frame.
    if (!this.seen && u.uJoin.value > 0.994) {
      const old = tree.geometry.drawRange.count
      const scene = new T.Scene(),
        sample = tree.clone()
      scene.add(sample)
      sample.geometry.setDrawRange(0, 18500)
      const prev = u.uRange.value
      u.uRange.value = 2
      this.camera.update(renderer, scene)
      u.uRange.value = prev
      sample.geometry.setDrawRange(0, old)
      this.seen = true
    }
    bow.visible = u.uBow.value > 0.003
    bow.scale.setScalar(Math.max(0.001, clamp(u.uBow.value) ** 0.6))
    bow.rotation.z = 0.029 * Math.sin(u.uTime.value * 1.37) + 0.12 * (1 - u.uBow.value)
    this.dust.visible =
      (u.uBow.value > 0 && u.uBow.value < 1) || (u.uRibbon.value > 0 && u.uRibbon.value < 1)
    this.glass.visible = this.caps.visible = u.uRibbon.value > 0.004
  }
  restore() {
    this.seen = false
  }
  dispose() {
    this.probe.dispose()
  }
}
