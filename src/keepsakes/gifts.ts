import * as T from 'three'
import finishGLSL from './gift-finish.glsl?raw'
import glowGLSL from './gift-glow.glsl?raw'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, rng, smooth, TAU } from '../utils/math'

type V = [number, number, number]
type Metal = T.MeshStandardMaterial
type Joint = (p: number) => void
const pi = Math.PI,
  half = pi / 2
const sides = [-1, 1]
const point = (p: V) => new T.Vector3(...p)
const zero: V = [0, 0, 0]

// All geometry sharing a finish and a rigid joint is baked into one draw call.
// The cache lives only until construction completes. No per-frame mesh rebuilding.
class Part extends T.Group {
  private sections = new Map<Metal, T.BufferGeometry[]>()
  constructor(parent: T.Group, position: V = zero) {
    super()
    this.position.set(...position)
    parent.add(this)
  }
  addShape(m: Metal, g: T.BufferGeometry, p: V = zero, rotation: V = zero) {
    g.rotateX(rotation[0])
      .rotateY(rotation[1])
      .rotateZ(rotation[2])
      .translate(...p)
    const a = this.sections.get(m) || []
    if (g.index) {
      a.push(g.toNonIndexed())
      g.dispose()
    } else a.push(g)
    this.sections.set(m, a)
  }
  box(m: Metal, size: V, p: V, r = 0, rotation: V = zero) {
    this.addShape(m, r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size), p, rotation)
  }
  disc(m: Metal, n: number, r: number, h: number, p: V, open = false, rot: V = zero) {
    const g = new T.CylinderGeometry(r, r, h, n, 1, open, n === 8 ? pi / 8 : 0)
    if (n === 8) {
      const flat = g.toNonIndexed()
      flat.computeVertexNormals()
      this.addShape(m, flat, p, rot)
      g.dispose()
      return
    }
    this.addShape(m, g, p, rot)
  }
  pipe(m: Metal, r: number, ...path: V[]) {
    if (path.length === 2) {
      const a = point(path[0]),
        b = point(path[1]),
        dir = b.clone().sub(a)
      const g = new T.CylinderGeometry(r, r, dir.length(), 5, 1, true)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
      this.addShape(m, g, a.lerp(b, 0.5).toArray())
    } else {
      this.addShape(
        m,
        new T.TubeGeometry(
          new T.CatmullRomCurve3(path.map(point)),
          Math.max(12, path.length * 3),
          r,
          5,
          false,
        ),
      )
    }
  }
  bead(m: Metal, r: number, p: V) {
    this.addShape(m, new T.IcosahedronGeometry(r, 0), p)
  }
  plate(m: Metal, outline: number[][], z: number, h = 0.005, bevel = 0.0015) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    this.addShape(
      m,
      new T.ExtrudeGeometry(shape, {
        depth: h,
        steps: 1,
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 1,
      }),
      [0, 0, z],
    )
  }
  star(m: Metal, r: number, [x, y, z]: V, spikes = 4) {
    const path = Array.from({ length: spikes * 2 }, (_, j) => {
      const a = (pi * j) / spikes,
        k = r * (j % 2 ? 0.26 : j % 4 ? 0.78 : 1)
      return [x + k * Math.sin(a), y + k * Math.cos(a)]
    })
    this.plate(m, path, z, 0.002, 0.00038)
  }
  // Bake fixed pieces into their parent without losing articulated descendants.
  weld() {
    const parent = this.parent as Part
    this.updateMatrix()
    for (const [mat, parts] of this.sections) {
      const a = parent.sections.get(mat) || []
      for (const part of parts) a.push(part.applyMatrix4(this.matrix))
      parent.sections.set(mat, a)
    }
    this.sections.clear()
    if (!this.children.length) parent.remove(this)
  }
  finish() {
    for (const [m, items] of this.sections) {
      const mesh = new T.Mesh(mergeGeometries(items, false), m)
      mesh.castShadow = mesh.receiveShadow = true
      this.add(mesh)
      for (const g of items) g.dispose()
    }
    this.sections.clear()
  }
}

function palette(index: number) {
  const rnd = rng(9020 + index)
  const tex = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < tex.length; i += 4) {
    const v = 186 + Math.floor(68 * rnd()) - ((i / 4) % 2) * 8
    tex[i] = tex[i + 1] = tex[i + 2] = v
    tex[i + 3] = 255
  }
  const grain = new T.DataTexture(tex, 128, 128)
  grain.magFilter = T.LinearFilter
  grain.generateMipmaps = true
  grain.minFilter = T.LinearMipMapLinearFilter
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.repeat.set(1.64, 1.64)
  grain.needsUpdate = true
  const finish = (
    color: number,
    metalness: number,
    roughness: number,
    params: T.MeshPhysicalMaterialParameters = {},
  ) =>
    new T.MeshPhysicalMaterial({
      color,
      metalness,
      roughness,
      envMapIntensity: 1.18,
      forceSinglePass: true,
      ...params,
    })
  const gold = finish(index === 2 ? 0xc99546 : 0xefba5f, 0.93, 0.235, { clearcoat: 0.18 })
  const satin = finish(index === 3 ? 0xe7cca7 : 0xf9c574, index === 3 ? 0.14 : 0.55, 0.32, {
    sheen: 1,
    sheenColor: 0xffe9bd,
    sheenRoughness: 0.45,
    side: T.DoubleSide,
    map: grain,
  })
  const wrap = finish(
    [0x730922, 0x0a1c3e, 0x073828, 0xe1a453, 0xddc496][index],
    [0.045, 0.14, 0.06, 0.69, 0.01][index],
    [0.81, 0.54, 0.63, 0.39, 0.87][index],
    {
      map: grain,
      side: T.DoubleSide,
      ...(index === 0 ? { sheen: 1, sheenColor: 0x991f37, sheenRoughness: 0.44 } : {}),
      ...(index === 2 ? { clearcoat: 0.31, clearcoatRoughness: 0.35 } : {}),
    },
  )
  const lining = finish([0x3b0814, 0x050f21, 0x062720, 0x965d21, 0xc79049][index], 0.18, 0.78, {
    side: T.DoubleSide,
  })
  const light = finish(0x804711, 0.36, 0.58, { side: T.DoubleSide })
  const opening = { value: 0 }
  function surface(mat: Metal, code: string, key: string) {
    mat.customProgramCacheKey = () => key
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.opening = opening
      shader.uniforms.parcelKind = { value: index }
      shader.uniforms.seamHeight = { value: [0.114, 0.166, 0.056, 0.17, 0.235][index] }
      shader.vertexShader =
        'varying vec3 parcelPosition;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n parcelPosition=position;',
        )
      shader.fragmentShader =
        'varying vec3 parcelPosition; uniform float parcelKind,opening,seamHeight;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', code + '\n#include <opaque_fragment>')
    }
  }
  surface(wrap, finishGLSL, 'parcel-finish')
  surface(light, glowGLSL, 'parcel-light')
  return { gold, satin, wrap, lining, light, opening }
}
type Palette = ReturnType<typeof palette>

// A closed fold of silk traced around its centerline. The lengthwise crease
// and a narrow threaded border remain legible at oblique camera angles.
function ribbon(node: Part, m: Palette, fn: (u: number, v: number) => V) {
  const g = new T.BufferGeometry()
  const pts: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const rows = 8,
    cols = 28
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const u = i / cols,
        v = j / rows,
        n = i * (rows + 1) + j
      pts.push(...fn(u, v * 2 - 1))
      uv.push(u, v)
      if (i < cols && j < rows) indices.push(n, n + 1, n + rows + 1, n + 1, n + rows + 2, n + rows + 1)
    }
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  node.addShape(m.satin, g)
  for (const sign of sides)
    node.pipe(m.gold, 0.00195, ...Array.from({ length: 15 }, (_, i) => fn(i / 14, sign)))
}
function bow(parent: Part, m: Palette, y: number, scale: number): Joint {
  const mount = new Part(parent, [0, y, 0])
  mount.scale.setScalar(scale)
  mount.box(m.satin, [0.108, 0.094, 0.145], [0, 0.066, 0.02], 0.039)
  const tails = new Part(mount)
  const loops = sides.map((s) => {
    const loop = new Part(mount, [s * 0.022, 0.045, 0])
    ribbon(loop, m, (u, a) => {
      const t = u * pi,
        b = Math.sin(t)
      return [
        s * (0.012 + 0.299 * b + 0.012 * b * a),
        0.096 * b +
          0.052 * Math.sin(2 * t) +
          (0.024 + 0.039 * b) * a +
          0.008 * Math.sin(a * 6 + t) +
          0.022 * s * b,
        0.093 * Math.sin(2 * t) + a * (0.022 + 0.029 * b) + 0.008 * Math.cos(5 * a) + 0.031 * s * b,
      ]
    })
    // Turn the tails over the edge of the lid. The notch is part of the
    // surface, so it stays attached through the untie animation.
    ribbon(tails, m, (u, a) => {
      const v = u - 0.064 * (1 - Math.abs(a)) * u ** 9
      const curl = smooth(0.56, 0.79, v),
        t = clamp(v / 0.7),
        w = 0.052 + 0.013 * t
      const x = s * (0.019 + 0.165 * t + 0.028 * Math.sin(7 * v) + a * w + 0.054 * curl)
      const rim = scale === 1 ? Math.sqrt(0.46 ** 2 - x * x) : 0.33
      const y =
        0.047 +
        0.036 * Math.sin(t * 5.6) ** 2 +
        0.013 * a * Math.cos(u * 7) -
        Math.max(0, v - 0.645) * (0.579 + 0.041 * s)
      const z = 0.029 + (rim - 0.029) * t + curl * (0.018 + 0.021 * Math.sin(v * 13 + a * 0.8))
      return [x, y, z]
    })
    return loop
  })
  mount.weld()
  return (p) => {
    const loosen = smooth(0.13, 0.34, p)
    tails.rotation.x = -0.23 * loosen - 0.19 * Math.sin(loosen * pi)
    loops.forEach((loop, i) => {
      loop.rotation.z = sides[i] * (-0.17 * loosen + 0.18 * Math.sin(pi * loosen))
      loop.rotation.y = sides[i] * loosen * 0.31
      loop.scale.x = 1 + 0.115 * loosen
    })
  }
}

// A hollow shell with an independently moving lid and a luminous inner rim.
// For the octagon the inscribed radius, not its circumradius, locates the foil.
function keepsake(root: T.Group, m: Palette, round: boolean): Joint {
  const n = round ? 56 : 8
  const r = round ? 0.435 : 0.493,
    q = round ? r : r * Math.cos(pi / 8)
  const foot = round ? -0.373 : -0.334,
    y = round ? 0.114 : 0.166,
    h = 0.118
  const body = new Part(root)
  const lid = new Part(root, [0, y, 0])
  const { wrap, lining, gold, light } = m
  body.disc(wrap, n, r, y - foot, [0, (y + foot) * 0.5, 0], true)
  body.disc(lining, n, r - 0.01, y - foot, [0, (y + foot) * 0.5, 0], true)
  body.disc(lining, n, r, 0.024, [0, foot + 0.008, 0])
  body.disc(gold, n, r + 0.002, 0.014, [0, foot + 0.022, 0], true)
  body.disc(gold, n, r + 0.001, 0.004, [0, foot + 0.05, 0], true)
  body.disc(light, n, r - 0.012, 0.022, [0, y + 0.003, 0], true)
  body.disc(light, n, r - 0.02, 0.01, [0, y - 0.115, 0])
  body.disc(gold, n, r + 0.003, 0.009, [0, y - 0.007, 0], true)
  lid.disc(wrap, n, r + 0.013, h, [0, h / 2, 0])
  lid.disc(gold, n, r - 0.027, 0.003, [0, -0.002, 0])
  lid.disc(lining, n, r - 0.033, 0.003, [0, -0.004, 0])
  lid.disc(gold, n, r + 0.016, 0.012, [0, 0.009, 0], true)
  lid.disc(gold, n, r + 0.015, 0.005, [0, h - 0.012, 0], true)
  lid.disc(gold, n, r - 0.026, 0.004, [0, h, 0])
  lid.disc(wrap, n, r - 0.032, 0.004, [0, h + 0.002, 0])
  const cy = (foot + y) / 2
  if (round) {
    // A die-stamped compass rose in the centre of the velvet box.
    for (const d of [0.088, 0.103])
      body.addShape(gold, new T.TorusGeometry(d, 0.0022, 5, 40), [0, cy, q + 0.002])
    body.disc(lining, 44, 0.093, 0.016, [0, cy, q - 0.007], false, [half, 0, 0])
    body.star(gold, 0.075, [0, cy, q + 0.003], 8)
    for (let j = 0; j < 28; j++) {
      const a = (TAU * j) / 28,
        pointY = cy + 0.047 * Math.sin(4 * a)
      if (Math.cos(a) > 0.94) continue
      const p: V = [Math.sin(a) * r, pointY, r * Math.cos(a)]
      body.bead(gold, j % 2 ? 0.0065 : 0.011, p)
    }
    for (const s of sides) {
      const band = new Part(body)
      band.rotation.y = s * half
      band.box(m.satin, [0.096, y - foot, 0.007], [0, cy, r + 0.001], 0.003)
      for (const edge of sides) band.box(gold, [0.003, y - foot, 0.003], [edge * 0.042, cy, r + 0.005])
      band.weld()
      lid.box(m.satin, [0.009, h, 0.095], [s * (r + 0.015), h / 2, 0])
    }
    lid.box(m.satin, [2 * r + 0.031, 0.009, 0.095], [0, h + 0.006, 0], 0.003)
  } else {
    const rnd = rng(8065)
    for (let i = 0; i < 8; i++) {
      const t = (i * pi) / 4
      const toFace = (x: number, yy: number, dist = q + 0.001): V => [
        Math.cos(t) * x + dist * Math.sin(t),
        cy + yy,
        dist * Math.cos(t) - Math.sin(t) * x,
      ]
      let previous: V = toFace(-0.146, rnd() * 0.14 - 0.07)
      for (let j = 0; j < 5; j++) {
        const p = toFace((j - 1.6) * 0.062, rnd() * 0.15 - 0.075)
        body.pipe(gold, 0.00195, previous, p)
        body.bead(gold, j === 2 ? 0.014 : 0.008, p)
        previous = p
      }
      for (let j = 0; j < 16; j++)
        body.bead(gold, 0.002 + rnd() * 0.0038, toFace(0.31 * (rnd() - 0.5), 0.364 * (rnd() - 0.5)))
      for (const s of sides) body.pipe(gold, 0.0023, toFace(0.163 * s, -0.17), toFace(0.163 * s, 0.21))
      for (const s of sides) {
        const u = s * 0.141
        body.pipe(gold, 0.002, toFace(s * 0.151, u - 0.016), toFace(s * 0.151, u + 0.016))
      }
    }
    body.star(gold, 0.047, [0.119, cy + 0.092, q + 0.003])
    body.star(gold, 0.035, [-0.088, cy - 0.113, q + 0.004])
    // Raised crescent and stars in the sky on the cover.
    lid.disc(gold, 48, 0.164, 0.01, [0, h + 0.009, 0])
    lid.disc(wrap, 48, 0.155, 0.011, [0, h + 0.012, 0])
    const moon = new Part(lid, [0, h + 0.02, 0])
    moon.rotation.x = -half
    moon.star(gold, 0.134, zero, 8)
    moon.bead(gold, 0.026, [0, 0, 0.005])
    for (let j = 0; j < 24; j++) {
      const a = (j * TAU) / 24
      moon.star(gold, j % 3 ? 0.014 : 0.028, [0.29 * Math.sin(a), 0.29 * Math.cos(a), -0.015])
    }
    moon.weld()
  }
  const untie = round ? bow(lid, m, h + 0.009, 1) : () => {}
  return (p) => {
    untie(p)
    const rise = smooth(0.21, 0.46, p),
      slide = smooth(0.29, 0.65, p)
    lid.position.set((round ? -0.36 : 0.36) * slide, y + 0.31 * rise - 0.36 * slide, -0.71 * slide)
    lid.rotation.set(-0.85 * slide, (round ? 1 : -1) * 0.67 * rise, (round ? 0.52 : -0.49) * slide)
  }
}

function casket(root: T.Group, m: Palette): Joint {
  const { wrap, lining, gold, light } = m
  const body = new Part(root),
    lid = new Part(root, [0, 0.056, -0.288])
  const width = 0.92,
    d = 0.576,
    y = 0.056,
    foot = -0.296,
    mid = (foot + y) * 0.5
  // The empty interior is enclosed by four padded sides.
  body.box(wrap, [width, 0.024, d], [0, foot, 0], 0.008)
  body.box(light, [width - 0.026, 0.02, d - 0.026], [0, -0.139, 0])
  for (const s of sides) {
    body.box(wrap, [width, 0.352, 0.025], [0, mid, s * 0.276], 0.009)
    body.box(wrap, [0.024, 0.352, d - 0.046], [s * 0.448, mid, 0], 0.008)
    body.box(gold, [width, 0.012, 0.029], [0, y - 0.012, s * 0.276], 0.003)
    body.box(gold, [0.029, 0.012, d - 0.046], [s * 0.448, y - 0.012, 0], 0.003)
    body.box(gold, [width, 0.025, 0.032], [0, foot + 0.017, s * 0.276], 0.005)
    body.box(gold, [0.032, 0.025, d], [s * 0.448, foot + 0.017, 0], 0.005)
    body.box(light, [0.014, 0.015, 0.55], [s * 0.438, y - 0.003, 0])
    body.box(light, [0.89, 0.015, 0.014], [0, y - 0.003, s * 0.267])
    for (const k of sides) {
      const x = s * 0.446,
        z = k * 0.276
      body.box(gold, [0.038, 0.352, 0.037], [x, mid, z], 0.008)
      body.box(gold, [0.109, 0.055, 0.044], [x - s * 0.033, foot + 0.038, z], 0.008)
      body.box(gold, [0.045, 0.055, 0.095], [x, foot + 0.038, z - k * 0.026], 0.008)
      body.box(gold, [0.074, 0.039, 0.069], [x - s * 0.036, foot - 0.022, z - k * 0.033], 0.009)
      const a = s * 0.283
      body.box(gold, [0.044, 0.35, 0.012], [a, mid, k * 0.289], 0.005)
      for (let i = 0; i < 5; i++) {
        body.bead(gold, 0.0096, [a, foot + 0.042 + i * 0.067, k * 0.296])
      }
      if (k === 1) {
        body.star(gold, 0.033, [s * 0.165, mid, 0.29])
        body.bead(gold, 0.008, [s * 0.111, mid, 0.29])
      }
    }
    for (const k of sides)
      body.pipe(gold, 0.0024, [s * 0.276, mid + k * 0.113, 0.29], [s * 0.091, mid + k * 0.113, 0.29])
  }
  // Barrel vault. The rear hinge pin passes through the curved roof's edge.
  const crown = new T.Shape()
  crown.moveTo(-0.288, 0)
  crown.lineTo(0.288, 0)
  crown.lineTo(0.288, 0.071)
  crown.bezierCurveTo(0.282, 0.274, -0.282, 0.274, -0.288, 0.071)
  crown.closePath()
  const roof = (mat: Metal, w: number, x: number, scale = 1) => {
    const g = new T.ExtrudeGeometry(crown, {
      steps: 1,
      depth: w,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      curveSegments: 42,
    })
    g.scale(scale, scale, 1).rotateY(half)
    lid.addShape(mat, g, [x - w / 2, 0, 0.288])
  }
  roof(wrap, 0.905, 0)
  for (const s of sides) {
    roof(gold, 0.036, 0.283 * s, 1.024)
    roof(gold, 0.017, 0.451 * s, 1.018)
    for (let j = 0; j < 7; j++) {
      const t = (pi * j) / 6
      lid.bead(gold, 0.009, [s * 0.283, 0.072 + 0.167 * Math.sin(t), 0.288 + 0.297 * Math.cos(t)])
    }
    body.disc(gold, 12, 0.019, 0.127, [s * 0.27, y, -0.293], false, [0, 0, half])
  }
  lid.box(gold, [width, 0.017, 0.014], [0, 0.011, d + 0.003], 0.003)
  body.plate(
    gold,
    [
      [-0.061, 0.011],
      [0.061, 0.011],
      [0.068, -0.116],
      [0, -0.157],
      [-0.068, -0.116],
    ],
    0.292,
    0.017,
    0.004,
  )
  const latch = new Part(lid, [0, 0.078, 0.599])
  latch.plate(
    gold,
    [
      [-0.059, 0],
      [0, 0.032],
      [0.059, 0],
      [0.04, -0.088],
      [0.04, -0.165],
      [0, -0.19],
      [-0.04, -0.165],
      [-0.04, -0.088],
    ],
    0,
    0.014,
    0.004,
  )
  latch.disc(gold, 16, 0.015, 0.126, [0, 0, 0.008], false, [0, 0, half])
  latch.disc(lining, 16, 0.015, 0.006, [0, -0.137, 0.018], false, [half, 0, 0])
  latch.box(lining, [0.014, 0.021, 0.003], [0, -0.156, 0.02])
  return (p) => {
    latch.rotation.x = -1.51 * smooth(0.095, 0.267, p) + 1.33 * smooth(0.36, 0.59, p)
    lid.rotation.x = -1.83 * smooth(0.267, 0.614, p)
  }
}

// Tall, brushed-gold carton. The side loops peel away from the lid before
// the cover translates and tips. Fine metallic edging binds the ivory satin.
function column(root: T.Group, m: Palette): Joint {
  const body = new Part(root),
    lid = new Part(root, [0, 0.17, 0])
  const { wrap, satin, light, gold, lining } = m
  body.box(lining, [0.57, 0.027, 0.495], [0, -0.402, 0], 0.009)
  body.box(light, [0.54, 0.01, 0.46], [0, 0.08, 0])
  for (const s of sides) {
    body.box(wrap, [0.572, 0.575, 0.019], [0, -0.1175, 0.24 * s], 0.006)
    body.box(wrap, [0.019, 0.575, 0.469], [0.276 * s, -0.1175, 0], 0.006)
    body.box(satin, [0.084, 0.575, 0.006], [0, -0.1175, 0.251 * s])
    body.box(satin, [0.006, 0.575, 0.084], [0.287 * s, -0.1175, 0])
    body.box(light, [0.55, 0.02, 0.008], [0, 0.165, 0.229 * s])
    body.box(light, [0.008, 0.02, 0.475], [s * 0.271, 0.165, 0])
    lid.box(satin, [0.09, 0.12, 0.008], [0, 0.06, 0.265 * s])
    lid.box(satin, [0.008, 0.12, 0.09], [0.303 * s, 0.06, 0])
    for (const k of sides) {
      body.box(gold, [0.004, 0.575, 0.004], [s * 0.037, -0.1175, 0.254 * k])
      body.box(gold, [0.004, 0.575, 0.004], [s * 0.288, -0.1175, 0.037 * k])
      body.box(gold, [0.004, 0.521, 0.004], [s * 0.258, -0.1175, 0.25 * k])
      body.box(gold, [0.226, 0.004, 0.005], [s * 0.147, 0.132 * k - 0.229, 0.25])
    }
    for (let j = 0; j < 7; j++) {
      const x = s * (0.146 + 0.044 * Math.sin(j * 2.5))
      body.star(gold, j % 3 === 0 ? 0.025 : 0.011, [x, -0.304 + j * 0.059, 0.251])
    }
  }
  lid.box(wrap, [0.601, 0.122, 0.526], [0, 0.06, 0], 0.012)
  lid.box(gold, [0.605, 0.009, 0.529], [0, 0.012, 0], 0.004)
  lid.box(satin, [0.086, 0.008, 0.534], [0, 0.124, 0], 0.003)
  lid.box(satin, [0.608, 0.008, 0.09], [0, 0.124, 0], 0.003)
  const untie = bow(lid, m, 0.13, 0.832)
  return (p) => {
    untie(p)
    const lift = smooth(0.205, 0.435, p),
      tilt = smooth(0.289, 0.6, p)
    lid.position.set(0.395 * tilt, 0.17 + 0.343 * lift - 0.583 * smooth(0.373, 0.615, p), -0.637 * tilt)
    lid.rotation.set(-0.294 * tilt, -0.21 * lift, -1.08 * tilt)
  }
}

function envelope(root: T.Group, m: Palette): Joint {
  const { wrap, gold, lining, light } = m
  const body = new Part(root)
  const flap = new Part(root, [0, 0.308, 0.039])
  const seal = new Part(root, [0, -0.048, 0.063])
  const crimson = new T.MeshPhysicalMaterial({
    color: 0x8d0618,
    roughness: 0.5,
    metalness: 0.048,
    clearcoat: 0.23,
    clearcoatRoughness: 0.27,
  })
  body.box(lining, [0.995, 0.621, 0.019], [0, 0, -0.021], 0.011)
  body.box(light, [0.949, 0.557, 0.009], [0, 0, -0.009])
  for (const s of sides) {
    body.plate(
      wrap,
      [
        [s * 0.496, -0.309],
        [s * 0.496, 0.309],
        [-s * 0.06, -0.054],
      ],
      0.01,
      0.012,
      0.002,
    )
    body.pipe(gold, 0.0028, [s * 0.482, 0.28, 0.024], [s * 0.482, -0.285, 0.024])
    body.pipe(lining, 0.0031, [s * 0.492, 0.309, 0.024], [0, -0.012, 0.024])
  }
  body.plate(
    wrap,
    [
      [-0.495, -0.309],
      [0.495, -0.309],
      [0.495, -0.291],
      [0, 0.04],
      [-0.495, -0.291],
    ],
    0.025,
    0.009,
    0.0025,
  )
  for (const s of sides) {
    body.pipe(gold, 0.0034, [s * 0.494, -0.288, 0.036], [0, 0.04, 0.036])
    body.pipe(gold, 0.002, [s * 0.479, -0.295, 0.036], [0, 0.023, 0.036])
    body.star(gold, 0.012, [s * 0.397, -0.27, 0.037])
  }
  body.pipe(gold, 0.0025, [-0.453, -0.268, 0.036], [0.453, -0.268, 0.036])
  flap.plate(
    wrap,
    [
      [-0.491, 0],
      [0.491, 0],
      [0.491, -0.016],
      [0.035, -0.362],
      [0, -0.372],
      [-0.035, -0.362],
      [-0.491, -0.016],
    ],
    0,
    0.008,
    0.003,
  )
  for (const s of sides) {
    flap.pipe(gold, 0.0035, [s * 0.485, -0.014, 0.011], [0, -0.371, 0.011])
    flap.pipe(gold, 0.0024, [s * 0.464, -0.013, 0.011], [0, -0.351, 0.011])
    flap.pipe(gold, 0.0025, [s * 0.48, -0.012, 0.011], [0, -0.012, 0.011])
    flap.star(gold, 0.019, [s * 0.194, -0.13, 0.013])
    flap.star(gold, 0.011, [s * 0.151, -0.152, 0.013])
  }
  // Irregular molten wax edge, impressed star die, two fine concentric rims.
  const wax = new T.CylinderGeometry(0.098, 0.103, 0.027, 64)
  const pos = wax.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      a = Math.atan2(z, x)
    const d = 1 + 0.042 * Math.sin(5 * a) + 0.024 * Math.sin(11 * a) + 0.018 * Math.sin(7 * a)
    pos.setX(i, x * d)
    pos.setZ(i, z * d)
  }
  wax.computeVertexNormals()
  seal.addShape(crimson, wax, [0, 0, 0.002], [half, 0, 0])
  seal.addShape(crimson, new T.TorusGeometry(0.086, 0.012, 9, 42), [0, 0, 0.015])
  seal.addShape(gold, new T.TorusGeometry(0.073, 0.0024, 5, 42), [0, 0, 0.018])
  seal.star(gold, 0.057, [0, 0, 0.018], 8)
  for (let i = 0; i < 8; i++)
    seal.bead(gold, 0.0036, [
      0.061 * Math.sin((i * pi) / 4 + 0.2),
      0.061 * Math.cos((i * pi) / 4 + 0.2),
      0.018,
    ])
  return (p) => {
    const release = smooth(0.072, 0.242, p),
      lower = smooth(0.139, 0.355, p)
    seal.position.set(0.135 * lower, -0.048 - 0.204 * lower, 0.063 + 0.158 * release)
    seal.rotation.set(0.21 * lower, 0.536 * release, -0.26 * lower)
    seal.scale.setScalar(1 - 0.999 * smooth(0.226, 0.335, p))
    flap.rotation.x = -3.35 * smooth(0.265, 0.551, p)
  }
}

// The plume is advanced entirely on the GPU. Reading progress instead of
// the clock makes the same path work when opening is interrupted and reversed.
function fountain(parent: T.Group, h: number, index: number) {
  const rnd = rng(140 + index)
  const g = new T.BufferGeometry(),
    seed = [0, 0, 2]
  for (let i = 0; i < 684; i++) seed.push(rnd(), rnd(), rnd())
  g.setAttribute('position', new T.Float32BufferAttribute(seed, 3))
  const m = new T.ShaderMaterial({
    uniforms: { progress: { value: 0 }, height: { value: h }, uOpacity: { value: 1 } },
    vertexShader: `
      uniform float progress, height;
      varying float intensity;
      varying float sizeK;
      varying float halo;
      void main(){
        float b = position.y;
        halo=step(1.5,position.z);
        float age = clamp((progress-.295-.245*b)*1.67,0.,1.);
        float a = position.x*47.32+age*2.62;
        float strength=position.z;
        float radius = .019+.115*b+age*(.35+1.48*strength);
        float y = height + (1.4+1.77*fract(position.x*123.)+.57*b)*age - 2.64*age*age;
        vec3 p = vec3(cos(a)*radius,y,sin(a)*radius);
        intensity = smoothstep(.0,.17,age)*(1.-smoothstep(.43,1.,age))*(1.-smoothstep(.93,1.,progress));
        intensity *= .62+.38*cos(a*4.+age*19.);
        sizeK = pow(strength,5.);
        if(halo>.5){
          p=vec3(0.,height+.085,.09);
          intensity=.88*smoothstep(.153,.414,progress)*(1.-smoothstep(.46,.927,progress));
        }
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize = clamp(mix(9.+sizeK*22.,814.,halo)*length(modelViewMatrix[0].xyz)/max(.01,-mv.z),2.,252.);
      }
    `,
    fragmentShader: `
      varying float intensity;
      varying float sizeK;
      varying float halo;
      uniform float uOpacity;
      void main(){
        vec2 p=abs(gl_PointCoord.xy-.5)*2.;
        float star=exp(-dot(p,p)*5.)+sizeK*exp(-20.*min(p.x,p.y)-2.8*max(p.x,p.y));
        float fog=exp(-5.9*dot(p,p));
        gl_FragColor=vec4(1.,.71,.29,mix(star,fog,halo)*intensity*uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  const cloud = new T.Points(g, m)
  cloud.frustumCulled = false
  cloud.visible = false
  cloud.raycast = () => {}
  parent.add(cloud)
  return (p: number) => {
    cloud.visible = p > 0.153 && p < 1
    m.uniforms.progress.value = p
  }
}

/** Positive Z is the decorated front. Progress 0..1 corresponds to 2.65 s. */
export function makeGift(index: number) {
  const group = new T.Group(),
    core = new T.Group()
  group.add(core)
  const m = palette(index)
  const joint =
    index < 2
      ? keepsake(core, m, index === 0)
      : index === 2
        ? casket(core, m)
        : index === 3
          ? column(core, m)
          : envelope(core, m)
  const parts: Part[] = []
  core.traverse((x) => {
    if (x instanceof Part) parts.push(x)
  })
  parts.forEach((a) => a.finish())
  const spray = fountain(core, [0.114, 0.166, 0.056, 0.17, 0.235][index], index)
  function update(progress: number, _time: number) {
    const p = clamp(progress),
      shudder = smooth(0, 0.07, p) * (1 - smooth(0.07, 0.226, p))
    core.rotation.z = 0.025 * shudder * Math.sin(p * 97)
    core.position.y = 0.014 * shudder * Math.sin(p * 73)
    m.opening.value = p
    joint(p)
    spray(p)
  }
  update(0, 0)
  return { group, update }
}
