import { clamp } from '../utils/math'
import type { Landmark } from './recognition'
import { same, type Selection } from '../keepsakes/journey'

export type Target = Selection & { x: number; y: number; w: number; h: number }
export const lockMs = 850

// A raised fingertip sits well above the wrist. Map a comfortable reach to
// the full viewport, so lower gifts are reachable without losing the wrist.
export function pointer(p: Landmark[], mobile: boolean) {
  const tip = p[8]
  const lift = clamp(p[0].y - tip.y, 0, .56)
  return {
    x: clamp((1 - 2 * tip.x) * (mobile ? 1.42 : 1.24), -1, 1),
    y: clamp((1 - 2 * (tip.y + lift * .42)) * 1.48, -1, 1),
  }
}

// Only front-facing, visible objects appear in hits. Prefer actual hits
// over nearby ones, with a small margin to avoid jitter between neighbours.
export function pickTarget(hits: Target[], x: number, y: number, previous?: Selection) {
  let best: Target | undefined
  let score = Infinity
  for (const hit of hits) {
    const dx = Math.abs(x - hit.x), dy = Math.abs(y - hit.y)
    const edge = Math.hypot(Math.max(0, dx - hit.w / 2), Math.max(0, dy - hit.h / 2))
    const held = same(hit, previous)
    const pad = clamp(Math.min(hit.w, hit.h) * .5, 25, 38)
    if (edge > pad + (held ? 13 : 0)) continue
    const cost = edge + .22 * Math.hypot(dx, dy) - (held ? 8 : 0)
    if (cost < score) {
      best = hit
      score = cost
    }
  }
  return best
}
