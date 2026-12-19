import type { InputTarget } from '../interactions/input'
export interface Player extends InputTarget {
  size(w: number, h: number, dpr: number, tier: number, mobile: boolean): void
  frame(seconds: number): void
  replay(): void
  dispose(): void
  restore?(): void
}
