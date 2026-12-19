import { Vector3 } from 'three'
import { rng, TAU, polar } from '../utils/math'

export const MAX_SPARKS = 148000
export const levels = [
  { a: -1.54, reach: 2.32, fall: 1.1, count: 16 },
  { a: -0.29, reach: 1.83, fall: 1.04, count: 14 },
  { a: 0.86, reach: 1.34, fall: 0.96, count: 12 },
  { a: 1.99, reach: 0.87, fall: 0.85, count: 10 },
]
export type TreePoint = { p: Vector3; light: number }
export type TreeBuffers = { position: Float32Array; dust: Float32Array; params: Float32Array }
// Branches have a bowed spine. Secondary sprays inherit its tangent,
// then form alternating fans of tertiary twigs with individual needles.
export function branches(seed = 241224) {
  const r = rng(seed),
    jitter = () => r() + r() - 1,
    tips: TreePoint[] = []
  for (const [i, L] of levels.entries()) {
    for (let row = 0; row < 4; row++) {
      const count = L.count - row
      for (let b = 0; b < count; b++) {
        const a0 = ((b + 0.46 * row + 0.137 * i + jitter() * 0.21) * TAU) / count
        const base = L.a + row * (i === 3 ? 0.21 : 0.226) + jitter() * 0.095
        const reach = L.reach * (1 - row * (i === 3 ? 0.205 : 0.174) + jitter() * 0.094)
        const drop = L.fall * (1 - row * (i === 3 ? 0.22 : 0.13)) + jitter() * 0.16
        const curl = jitter() * 0.38,
          roll = jitter() * 0.18,
          phase = r() * TAU,
          light = (0.6 + r() * 0.9) * (row === 0 ? 1.83 : row === 1 ? 0.89 : 0.42)
        function spine(t: number) {
          const angle = a0 + curl * t * t + 0.027 * Math.sin(t * 7 + phase)
          const y = base - drop * (0.2 * t + 0.8 * Math.pow(t, 1.21)) + 0.06 * Math.sin(t * 7 + phase) * t
          return polar(angle, reach * t, y)
        }
        const segments = Math.round(8 + reach * 5)
        // Tiny highlights trace curved primary veins. Keep the fan on the
        // underside sparse enough that the next whorl reads through it.
        if (row === 0 || row === 1) {
          const grain = rng((i + 1) * 32344 + row * 187 + b * 131)
          const end = spine(1)
          for (let f = 0; f < 9; f++) {
            const at = 0.39 + f * 0.066
            const base = spine(at)
            const s = f % 2 ? -1 : 1
            const v = polar(
              a0 + curl * at + s * (0.58 + grain() * 0.44),
              0.19 * reach,
              -0.08 - 0.147 * grain(),
            )
            const n = 19 + Math.floor(reach * 11)
            for (let k = 0; k < n; k++) {
              const d = (k + grain()) / n
              const pos = base.clone().addScaledVector(v, d)
              pos.y += 0.046 * Math.sin(d * Math.PI) + (grain() - 0.5) * 0.026
              pos.x += (grain() - 0.5) * 0.023
              pos.z += (grain() - 0.5) * 0.023
              tips.push({ p: pos, light: light * (1.17 + 0.57 * grain()) })
            }
          }
          for (let k = 0; k < 100; k++) {
            const d = grain()
            const tip = end.clone()
            tip.x += Math.sin(a0 + curl) * d * 0.136 + (grain() - 0.5) * 0.043
            tip.z += Math.cos(a0 + curl) * d * 0.136 + (grain() - 0.5) * 0.043
            tip.y -= 0.142 * d * d + grain() * 0.036
            tips.push({ p: tip, light: light * 0.59 })
          }
        }
        for (let j = 0; j < segments; j++) {
          const t = (j + 0.3 + r() * 0.65) / segments
          const root = spine(t),
            rad = a0 + curl * t * t
          const length =
            (0.08 + 0.21 * (1 - t) + 0.08 * Math.sin(t * 3.14)) * (0.5 + 0.23 * reach) * (1 + r() * 0.56)
          for (const side of [-1, 1]) {
            const dir = rad + side * (0.69 + 0.42 * r()) + t * curl
            const incline = roll * side + jitter() * 0.68 - 0.32 * t + 0.17
            const sprig = polar(dir, length, incline * length)
            const f = light * (0.54 + r() * 0.89)
            for (let k = 0; k < 6; k++) {
              const h = (k + r()) / 6
              const mid = root.clone().addScaledVector(sprig, h)
              mid.y += 0.064 * Math.sin(h * 3.14) + 0.04 * h
              const axis = dir + (k % 2 === 0 ? -1 : 1) * (0.44 + r() * 0.81)
              const end = polar(axis, (0.05 + r() * 0.08) * (1 - 0.4 * h), 0.03 + 0.109 * r() - 0.071 * t)
              for (let m = 0; m < 7; m++) {
                const s = r()
                const q = mid.clone().addScaledVector(end, s)
                const gap = (0.009 + 0.028 * s) * (m === 0 ? 2 : 1)
                q.x += jitter() * gap
                q.y += jitter() * gap
                q.z += jitter() * gap
                tips.push({ p: q, light: f * (0.6 + h * 0.48 + s * 0.27) })
              }
            }
          }
          for (let k = 0; k < 7; k++) tips.push({ p: spine((j + r()) / segments), light: light * 1.22 })
        }
      }
    }
  }
  return tips
}

// Every prefix is a stratified sample, so LOD can change the draw
// range without changing positions, branch structure or twinkle phases.
export function makeTree(n = MAX_SPARKS): TreeBuffers {
  const sprigs = branches(),
    r = rng(54531)
  const position = new Float32Array(n * 3),
    dust = new Float32Array(n * 3),
    params = new Float32Array(n * 4)
  for (let k = sprigs.length - 1; k > 0; k--) {
    const j = Math.floor(r() * (k + 1))
    ;[sprigs[k], sprigs[j]] = [sprigs[j], sprigs[k]]
  }
  let index = 0
  for (let j = 0; j < n; j++) {
    const type = r(),
      kind = type < 0.098 ? 0 : type < 0.922 ? 1 : type < 0.954 ? 2 : 3
    const node = sprigs[index++ % sprigs.length]
    let { x, y, z } = node.p,
      light = node.light
    if (kind === 0) {
      const t = r(),
        a = r() * TAU,
        rad = (1 - t) * r() ** 0.7 * 1.19 + 0.012
      x = rad * Math.sin(a)
      y = t * 5.85 - 2.92
      z = rad * Math.cos(a)
      light = 0.32 + 0.51 * r()
    } else if (kind === 2 || kind === 3) {
      const scale = 1 + r() * 0.13
      x *= scale
      z *= scale
      y += r() * 0.14 - 0.08
    }
    position[j * 3] = x
    position[j * 3 + 1] = y
    position[j * 3 + 2] = z
    // A loose, inclined field of filaments and unbound dust at varying depths.
    const arm = j % 5,
      field = r() < 0.56
    const h = r(),
      radius = Math.pow(h, 0.76) * 10.8 + 0.18
    const a =
      (arm * TAU) / 5 + 1.09 * Math.log(radius + 0.18) + (r() + r() + r() - 1.5) * (0.095 + h * 0.14)
    dust[3 * j] = field ? (r() - 0.5) * 24 : radius * Math.cos(a)
    dust[3 * j + 1] = field
      ? (r() - 0.5) * 16
      : radius * 0.49 * Math.sin(a) + (r() + r() - 1) * (0.084 + radius * 0.138)
    dust[3 * j + 2] = field ? (r() - 0.5) * 19 : radius * 0.73 * Math.sin(a) + (r() + r() - 1) * 1.8
    params[j * 4] = r()
    params[j * 4 + 1] = r()
    params[j * 4 + 2] = kind
    params[j * 4 + 3] = light
  }
  return { position, dust, params }
}
