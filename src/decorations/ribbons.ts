import { mini } from '../i18n'
import * as T from 'three'
import { rng, polar, TAU } from '../utils/math'
import { lightCloud } from '../particles/lights'
import common from '../shaders/common.glsl?raw'
import vs from '../shaders/ribbon.vert.glsl?raw'
import fs from '../shaders/ribbon.frag.glsl?raw'
import bead from '../shaders/beads.vert.glsl?raw'
import type { Shared } from '../core/uniforms'
function track(t: number, side: number, lane: number, depth = 0) {
  const a = TAU * (2.04 * t - 0.096) + Math.PI * side + 0.11 * Math.sin(t * 11 + side)
  const rad =
    (0.2 + 2.31 * (1 - t) ** 0.98 + 0.13 * Math.sin(24 * t + 0.3)) * (1 + 0.03 * Math.sin(a * 3))
  const y = -2.55 + 5.37 * t + 0.096 * Math.sin(10 * t + side * 2)
  const turn = t * 16.4 + side * 1.73 + Math.sin(13 * t)
  const w = lane * (0.093 - 0.046 * t) * (0.91 + 0.23 * Math.sin(t * 32.1 + side))
  const offset = Math.cos(turn) * w + Math.sin(turn) * depth
  return polar(a, rad + offset, y + w * Math.sin(turn) - depth * Math.cos(turn))
}
export function ribbons(u: Shared) {
  const g = new T.Group()
  const pos: number[] = [],
    rails: number[] = [],
    faces: number[] = [],
    dots: number[] = [],
    seed: number[] = []
  const random = rng(3640)
  for (const side of [0, 1]) {
    const n = mini ? 308 : 460,
      m = mini ? 8 : 12
    for (let j = 0; j <= n; j++) {
      for (let k = 0; k <= m; k++) {
        const t = j / n,
          angle = (TAU * k) / m,
          lane = Math.cos(angle)
        const p = track(t, side, lane, Math.sin(angle) * 0.007)
        const i = pos.length / 3
        pos.push(p.x, p.y, p.z)
        rails.push(t, lane, Math.sin(angle))
        if (j < n && k < m) faces.push(i, i + 1, i + m + 1, i + 1, i + m + 2, i + m + 1)
      }
    }
    for (let j = 0; j < 8200; j++) {
      const t = random(),
        lane = random() < 0.48 ? (j % 2 === 0 ? -1 : 1) : (random() - 0.5) * 2
      const p = track(t, side, lane),
        d = 0.009 + random() ** 6 * 0.145
      dots.push(p.x + (random() - 0.5) * d, p.y + (random() - 0.5) * d, p.z + (random() - 0.5) * d)
      seed.push(t, random(), random(), random())
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('rail', new T.Float32BufferAttribute(rails, 3))
  geo.setIndex(faces)
  const silk = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { ...u },
      vertexShader: common + vs,
      fragmentShader: common + fs,
      side: T.FrontSide,
      depthWrite: true,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  )
  silk.renderOrder = -1
  const glitter = lightCloud(u, bead, { position: new Float32Array(dots), data: new Float32Array(seed) })
  glitter.renderOrder = 1
  g.add(silk, glitter)
  return g
}
