import { gsap } from 'gsap'
import { clamp, smooth } from '../utils/math'
import type { Shared } from './uniforms'

export type Stage = 'field' | 'gathering' | 'tree' | 'burst' | 'drifting'
export type Cue =
  | 'comet'
  | 'gather'
  | 'chord'
  | 'scatter'
  | 'touch'
  | 'burst'
  | 'hand'
  | 'memory'
  | 'unlock'
  | 'climax'
// Cubic Hermite segments preserve velocity even during an interrupted return.
export class Morph {
  x = 0
  speed = 0
  target = 0
  private t = 1
  private duration = 1
  private origin = 0
  private tangent = 0
  go(target: number) {
    this.origin = this.x
    this.tangent = this.speed
    this.target = target
    this.t = 0
    this.duration = clamp(0.74 + 1.04 * Math.abs(this.x - target), 0.75, 1.78)
    if ((this.x - target) * this.speed > 0) {
      this.duration = Math.min(
        this.duration,
        Math.max(0.48, (4.0 * (target === 1 ? this.x : 1 - this.x)) / Math.abs(this.speed)),
      )
    }
  }
  update(dt: number) {
    if (this.t >= 1) return this.x
    this.t = Math.min(1, this.t + dt / this.duration)
    const u = this.t
    if (u === 1) {
      this.speed = 0
      this.x = this.target
      return this.x
    }
    this.x =
      this.origin +
      (this.target - this.origin) * u * u * (3 - 2 * u) +
      this.tangent * this.duration * u * (1 - u) * (1 - u)
    this.speed =
      ((this.target - this.origin) * 6 * u * (1 - u)) / this.duration + this.tangent * (1 - u) * (1 - 3 * u)
    return this.x
  }
}
export class Sequence {
  clock = 0
  elapsed = 0
  intro = true
  target = true
  stage: Stage = 'field'
  morph = new Morph()
  private pose = { swirl: 0, join: 0, ribbon: 0, bow: 0, wave: 0, dolly: 1.18 }
  private timeline = gsap.timeline({ paused: true })
  private catchup = 0
  private interrupted = { ribbon: 0, bow: 0, swirl: 0, wave: 0 }
  constructor(
    private u: Shared,
    public cue: (name: Cue) => void = () => {},
  ) {
    this.timeline
      .to(this.pose, { swirl: 1, duration: 1.32, ease: 'power2.inOut' }, 0.68)
      .to(this.pose, { join: 1, duration: 1.67, ease: 'none' }, 1.91)
      .to(this.pose, { dolly: 0.946, duration: 4.1, ease: 'sine.inOut' }, 0.25)
      .to(this.pose, { ribbon: 1, duration: 1.06, ease: 'sine.inOut' }, 3.4)
      .to(this.pose, { bow: 1, duration: 0.62, ease: 'back.out(1.35)' }, 4.42)
      .to(this.pose, { wave: 1.28, duration: 0.69, ease: 'sine.inOut' }, 4.66)
      .to(this.pose, { dolly: 1, duration: 1.45, ease: 'power2.inOut' }, 4.55)
  }
  replay() {
    this.timeline.time(0)
    this.pose.swirl = this.pose.join = this.pose.bow = this.pose.wave = this.pose.ribbon = 0
    this.pose.dolly = 1.18
    this.elapsed = 0
    this.intro = true
    this.target = true
    this.stage = 'field'
    this.morph = new Morph()
    this.u.uFlash.value = this.u.uBlast.value = this.u.uClick.value.z = -20
    this.u.uFlow.value = 0
    this.u.uMix.value = 0
    this.catchup = 0
  }
  set(gather: boolean) {
    if (this.target === gather && !this.intro) return
    if (this.intro) {
      Object.assign(this.interrupted, this.pose)
      this.catchup = 1
      this.morph.x = this.pose.join
      this.morph.speed = this.elapsed > 1.91 && this.elapsed < 3.58 ? 1 / 1.67 : 0
      this.intro = false
    }
    this.target = gather
    this.morph.go(gather ? 1 : 0)
    this.stage = gather ? 'gathering' : 'burst'
    this.cue(gather ? 'gather' : 'scatter')
    if (!gather) this.u.uBlast.value = this.clock
  }
  burst() {
    this.u.uFlash.value = this.clock
    this.cue('burst')
  }
  get dolly() {
    return this.pose.dolly
  }
  update(dt: number) {
    const u = this.u
    this.clock += dt
    const before = this.elapsed
    this.elapsed += dt
    u.uTime.value = this.clock
    if (this.intro) {
      this.timeline.time(this.elapsed)
      if (before < 0.15 && this.elapsed >= 0.15) this.cue('comet')
      if (before < 1.68 && this.elapsed >= 1.68) this.cue('gather')
      if (before < 4.72 && this.elapsed >= 4.72) this.cue('chord')
      if (before < 5.12 && this.elapsed >= 5.12) u.uFlash.value = this.clock - (this.elapsed - 5.12)
      this.stage = this.elapsed < 1 ? 'field' : this.elapsed < 3.6 ? 'gathering' : 'tree'
      if (this.elapsed >= 6) {
        this.intro = false
        this.morph.x = this.morph.target = 1
      }
    } else {
      const prev = this.morph.x,
        j = this.morph.update(dt)
      if (prev < 0.91 && j >= 0.91) this.cue('chord')
      this.catchup = Math.max(0, this.catchup - dt * 1.9)
      const mix = (v: number, old: number) => v + (old - v) * smooth(0, 1, this.catchup)
      this.pose.swirl = mix(0.41 * Math.sin(Math.PI * clamp(j)), this.interrupted.swirl)
      this.pose.join = j
      this.pose.bow = mix(smooth(0.8, 1, j), this.interrupted.bow)
      this.pose.ribbon = mix(smooth(0.44, 0.99, j), this.interrupted.ribbon)
      this.pose.wave = mix(smooth(0.73, 1, j) * 1.28, this.interrupted.wave)
      this.pose.dolly += (1 - this.pose.dolly) * (1 - Math.exp(-dt * 4))
      if (j >= 0.999 && this.target) this.stage = 'tree'
      if (j <= 0.001 && !this.target) this.stage = 'drifting'
      u.uFlow.value += (1 - smooth(0.2, 0.9, j)) * dt * 0.2
      u.uMix.value = Math.min(1, u.uMix.value + dt * 1.6)
    }
    u.uJoin.value = this.pose.join
    u.uSwirl.value = this.pose.swirl
    u.uRibbon.value = this.pose.ribbon
    u.uBow.value = this.pose.bow
    u.uWave.value = this.pose.wave
    u.uOpen.value = this.elapsed
  }
  dispose() {
    this.timeline.kill()
  }
}
