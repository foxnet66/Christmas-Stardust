import { Vector3 } from 'three'
export const TAU = Math.PI * 2
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function rng(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const polar = (a: number, r: number, y: number) => new Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
export const damp = (x: number, y: number, k: number, dt: number) => x + (y - x) * -Math.expm1(-k * dt)
