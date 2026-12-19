import * as T from 'three'
import { rng, TAU } from '../utils/math'
import type { Shared } from '../core/uniforms'
import shared from '../shaders/common.glsl?raw'
import star from '../shaders/spark.frag.glsl?raw'
import tree from '../shaders/tree.vert.glsl?raw'
import space from '../shaders/space.vert.glsl?raw'
import { makeTree } from './grove'

export function lightCloud(
  u: Shared,
  vs: string,
  buf: Record<string, Float32Array>,
  fs = star,
  extra = {},
) {
  const geo = new T.BufferGeometry()
  for (const [key, ary] of Object.entries(buf))
    geo.setAttribute(key, new T.BufferAttribute(ary, (3 * ary.length) / buf.position.length))
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, ...extra },
    vertexShader: shared + vs,
    fragmentShader: shared + fs,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
  const cloud = new T.Points(geo, mat)
  cloud.frustumCulled = false
  return cloud
}
export const pine = (u: Shared) => lightCloud(u, tree, { ...makeTree() })
export function universe(u: Shared) {
  const r = rng(70115)
  const pos: number[] = [],
    params: number[] = []
  for (const [k, n] of [6100, 1380, 108, 39, 4800, 5800].entries()) {
    for (let i = 0; i < n; i++) {
      const a = TAU * r(),
        b = r()
      if (k === 0) pos.push((r() - 0.5) * 55, (r() - 0.5) * 34, -6 - 24 * r())
      if (k === 1) pos.push((r() - 0.5) * 23, (r() - 0.5) * 12, -8 + 14 * r())
      if (k === 2) pos.push((r() - 0.5) * 19, (r() - 0.5) * 10, -5 + 9 * r())
      if (k === 3) pos.push((r() - 0.5) * 10, (r() - 0.5) * 6.5, 5.3 + 3.4 * r())
      if (k === 4) {
        const rad = i < 1200 ? 0.45 + r() ** 0.5 * 4.2 : 0.9 + (i % 4) * 0.74 + (r() + r() - 1) * 0.19
        pos.push(Math.sin(a) * rad, -3.24 + r() ** 4 * 0.22, Math.cos(a) * rad)
      }
      if (k === 5) pos.push(Math.sin(a), 0.22 + Math.pow(r(), 2) * 5.44, Math.cos(a))
      params.push(r(), b, k, r())
    }
  }
  const cloud = lightCloud(u, space, { position: new Float32Array(pos), data: new Float32Array(params) })
  cloud.renderOrder = -3
  return cloud
}
