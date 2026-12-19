import { clamp, smooth } from '../utils/math'

export type Selection = { kind: 'photo' | 'gift'; index: number }
export type Phase =
  | 'tree'
  | 'fly'
  | 'inspect'
  | 'opening'
  | 'read'
  | 'closing'
  | 'home'
  | 'album'
  | 'film'
  | 'editor'
export const same = (a?: Selection, b?: Selection) => !!a && !!b && a.kind === b.kind && a.index === b.index
export const keyOf = (o: Selection) => o.kind + o.index
export const FILM = 14
// The only owner of transitions. Input never owns a tween or a completion timer.
export class Journey {
  phase: Phase = 'tree'
  selected?: Selection
  previous?: Selection
  direction = 1
  progress = 0
  opening = 0
  slide = 0
  cinema = 0
  pending = false
  get focus() {
    return smooth(0, 1, this.progress)
  }
  get blocked() {
    return this.phase !== 'tree'
  }
  get context() {
    if (this.phase === 'tree') return 'tree' as const
    if (this.phase === 'inspect' || this.phase === 'read') return this.selected!.kind
    return 'blocked' as const
  }
  select(item: Selection) {
    if (this.blocked) return false
    this.phase = 'fly'
    this.selected = item
    return true
  }
  unwrap() {
    if (this.phase !== 'inspect' || this.selected?.kind !== 'gift') return false
    this.phase = 'opening'
    return true
  }
  turn(step: number, n: number) {
    if (this.phase !== 'inspect' || this.selected?.kind !== 'photo' || n < 2) return false
    this.previous = this.selected
    this.direction = step > 0 ? 1 : -1
    this.selected = { kind: 'photo', index: (this.selected.index + this.direction + n) % n }
    this.slide = 0
    this.phase = 'album'
    return true
  }
  close() {
    if (!this.selected || this.phase === 'home' || this.phase === 'closing') return
    if (this.phase === 'album') {
      this.pending = true
      return
    }
    this.phase = this.opening > 0 ? 'closing' : 'home'
  }
  start() {
    if (this.blocked) return false
    this.phase = 'film'
    this.cinema = 0
    return true
  }
  stop() {
    if (this.phase === 'film') {
      this.phase = 'tree'
      this.cinema = 0
    }
  }
  step(dt: number) {
    if (this.phase === 'film') this.cinema = Math.min(FILM, this.cinema + dt)
    else if (this.phase === 'fly') {
      this.progress = clamp(this.progress + dt / 0.88)
      if (this.progress === 1) this.phase = 'inspect'
    } else if (this.phase === 'opening') {
      this.opening = clamp(this.opening + dt / 2.65)
      if (this.opening === 1) this.phase = 'read'
    } else if (this.phase === 'album') {
      this.slide = clamp(this.slide + dt / 0.54)
      if (this.slide === 1) {
        this.phase = this.pending ? 'home' : 'inspect'
        this.previous = undefined
        this.pending = false
      }
    } else if (this.phase === 'closing') {
      this.opening = clamp(this.opening - dt / 1.33)
      if (!this.opening) this.phase = 'home'
    } else if (this.phase === 'home') {
      this.progress = clamp(this.progress - dt / 0.76)
      if (!this.progress) {
        this.phase = 'tree'
        this.selected = undefined
      }
    }
  }
}
export function slots(count: number, start: number) {
  const n = Math.min(count, 6)
  return Array.from({ length: n }, (_, i) => (start + i) % count)
}
export function place(kind: 'photo' | 'gift', slot: number, count: number) {
  if (kind === 'gift')
    return {
      az: [-0.48, 0.57, 1.87, 3.06, 4.38][slot],
      y: [-1.48, -2.12, -1.16, -1.84, -2.21][slot],
      size: [0.61, 0.66, 0.63, 0.59, 0.62][slot],
    }
  const n = Math.min(6, Math.max(1, count))
  const az =
    n > 3
      ? [0, -1, 1.06, -2.1, 2.13, 3.08][slot]
      : (n === 3 ? [0, -1.16, 1.33] : n === 2 ? [-0.42, 0.63] : [0])[slot]
  return {
    az,
    y: [1.34, 0.21, -0.31, -0.2, 1.15, 0.23][slot],
    size: [0.68, 0.71, 0.72, 0.7, 0.68, 0.73][slot],
  }
}
