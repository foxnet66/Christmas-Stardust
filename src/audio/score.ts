import type { Cue } from '../core/sequence'
import { rng } from '../utils/math'

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
// Original 6/8 miniature, "Snowglass". Every bar carries its own voicing
// and small variations of a falling five-note celesta motif.
const voicings = [
  [38, 45, 54, 61, 64],
  [35, 42, 50, 57, 62],
  [31, 38, 47, 54, 57],
  [33, 40, 49, 55, 62],
  [38, 45, 52, 57, 66],
  [35, 42, 50, 57, 61],
  [31, 38, 47, 54, 62],
  [33, 40, 50, 52, 61],
]
const tune = [
  [74, 0, 81, 78, 0, 76],
  [73, 0, 0, 69, 71, 73],
  [74, 0, 78, 81, 0, 78],
  [76, 0, 0, 73, 69, 0],
  [78, 0, 81, 85, 83, 81],
  [78, 0, 76, 74, 0, 69],
  [71, 74, 78, 76, 0, 74],
  [73, 0, 69, 64, 0, 0],
]
const barLength = 3.34
type Timbre = 'felt' | 'bell' | 'bowed' | 'ice'
const harmonics: Record<Timbre, number[][]> = {
  felt: [
    [1, 1],
    [2.002, 0.28],
    [3.008, 0.11],
    [4.015, 0.042],
  ],
  bell: [
    [1, 1],
    [2.01, 0.19],
    [2.73, 0.095],
    [4.13, 0.038],
    [5.4, 0.012],
  ],
  bowed: [
    [0.996, 0.48],
    [1.005, 0.43],
    [2, 0.12],
    [3.001, 0.066],
  ],
  ice: [
    [1, 1],
    [1.51, 0.25],
    [2.48, 0.13],
    [3.14, 0.05],
  ],
}
export class Score {
  private input: GainNode
  private master: GainNode
  private impulse: ConvolverNode
  private noise: AudioBuffer
  private next = 0.04
  private bar = 0
  private random = rng(20261225)
  constructor(private ctx: BaseAudioContext) {
    const room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 3.7), ctx.sampleRate)
    for (let k = 0; k < 2; k++) {
      const ch = room.getChannelData(k)
      for (let i = 0; i < ch.length; i++) ch[i] = (this.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3.8)
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = this.random() * 2 - 1
    this.impulse = ctx.createConvolver()
    this.impulse.buffer = room
    const wet = ctx.createGain()
    wet.gain.value = 0.48
    this.input = ctx.createGain()
    this.master = ctx.createGain()
    this.master.gain.value = 0.89
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.knee.value = 12
    limiter.ratio.value = 4
    this.input.connect(this.impulse).connect(wet).connect(this.master)
    this.input.connect(this.master).connect(limiter).connect(ctx.destination)
  }
  gain(on: boolean, depth = 1) {
    this.master.gain.setTargetAtTime(on ? 0.89 * depth : 0, this.ctx.currentTime, 0.045)
  }
  private key(note: number, t: number, dur: number, level: number, voice: Timbre = 'felt', pan = 0) {
    const c = this.ctx,
      panner = c.createStereoPanner()
    panner.pan.value = pan
    panner.connect(this.input)
    const f = midi(note)
    for (const [ratio, power] of harmonics[voice]) {
      if (f * ratio > 15000) continue
      const oscillator = c.createOscillator(),
        amp = c.createGain()
      oscillator.frequency.value = f * ratio
      const attack = voice === 'bowed' ? 0.94 : voice === 'felt' ? 0.012 : 0.004
      const len = dur / (1 + (ratio - 1) * 0.25)
      amp.gain.setValueAtTime(0.000001, t)
      amp.gain.exponentialRampToValueAtTime(level * power, t + attack)
      if (voice === 'bowed') amp.gain.linearRampToValueAtTime(level * power * 0.8, t + dur * 0.56)
      amp.gain.exponentialRampToValueAtTime(0.00001, t + len + attack)
      oscillator.connect(amp).connect(panner)
      oscillator.start(t)
      oscillator.stop(t + len + attack + 0.02)
    }
  }
  private wind(t: number, rising: boolean, duration: number) {
    const ctx = this.ctx,
      src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      vol = ctx.createGain()
    src.buffer = this.noise
    filter.type = 'bandpass'
    filter.Q.value = 0.94
    filter.frequency.setValueAtTime(rising ? 310 : 4800, t)
    filter.frequency.exponentialRampToValueAtTime(rising ? 6500 : 190, t + duration)
    vol.gain.setValueAtTime(0.00001, t)
    vol.gain.linearRampToValueAtTime(0.066, t + (rising ? 0.68 : 0.14) * duration)
    vol.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(filter).connect(vol).connect(this.input)
    src.start(t)
    src.stop(t + duration)
  }
  pump(until = this.ctx.currentTime + 0.32) {
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.04
    while (this.next < until) {
      const k = this.bar % 8,
        chord = voicings[k],
        time = this.next
      chord.forEach((note, i) => {
        this.key(note, time + i * 0.067, 5.3, i < 2 ? 0.049 : 0.035, 'bowed', (i - 2) * 0.18)
        if (i < 3) this.key(note + 12, time + i * 0.19, 3.1, 0.066 - i * 0.009, 'felt', -0.28 + i * 0.18)
      })
      tune[k].forEach((note, i) => {
        if (!note) return
        const at = time + (i * barLength) / 6 + 0.017 * this.random()
        this.key(note, at, 3.22, i === 0 ? 0.078 : 0.058, 'felt', 0.19)
        if (i === 3 || i === 0) this.key(note + 12, at + 0.027, 3.68, 0.011, 'bell', -0.32)
      })
      if (k % 2 === 1)
        for (const j of [0, 1, 3]) this.key(95 + j, time + 2.51 + j * 0.11, 0.47, 0.006, 'ice', 0.58)
      this.bar++
      this.next += barLength
    }
  }
  cue(name: Cue, t = this.ctx.currentTime + 0.012) {
    if (name === 'comet' || name === 'gather' || name === 'scatter' || name === 'burst') {
      const up = name === 'gather'
      const down = name === 'scatter'
      this.wind(t, !down, name === 'comet' ? 0.69 : 1.43)
      const motif = up
        ? [62, 66, 69, 73, 74, 78, 81, 85, 90, 93]
        : down
          ? [90, 85, 81, 78, 74, 73, 69, 66]
          : name === 'comet'
            ? [86, 90, 93, 97]
            : [74, 81, 85, 90, 93, 98]
      motif.forEach((n, i) => {
        const s = i / motif.length
        this.key(
          n,
          t + (up ? 1.52 * (1 - (1 - s) ** 1.66) : i * 0.088),
          up ? 2.2 : 1.75,
          0.016 + 0.023 * (up ? s : 1 - s),
          'bell',
          down ? 0.81 - 1.6 * s : 1.6 * s - 0.81,
        )
      })
    }
    if (name === 'memory' || name === 'unlock') {
      const notes = name === 'memory' ? [69, 76, 81] : [57, 64, 69, 78, 81]
      notes.forEach((n, i) => this.key(n, t + i * 0.129, 2.8, 0.089 - i * 0.008, 'felt', -0.26 + 0.12 * i))
      if (name === 'unlock') this.wind(t + 0.27, true, 1.41)
    }
    if (name === 'climax') {
      this.wind(t, true, 1.36)
      ;[38, 45, 54, 62, 69, 74, 81].forEach((n, i) =>
        this.key(n, t + 0.16 * i, 4.3, 0.071, 'bowed', i * 0.18 - 0.55),
      )
      ;[62, 66, 69, 74, 78, 81, 86, 90, 93, 98].forEach((n, i) =>
        this.key(n, t + 0.162 * i, 3.35, 0.065, i > 6 ? 'bell' : 'felt', i * 0.13 - 0.57),
      )
    }
    if (name === 'chord') {
      ;[50, 57, 66, 74, 81, 85, 90].forEach((n, i) =>
        this.key(n, t + i * 0.052, 4.9, 0.069 - i * 0.006, 'bell', i * 0.2 - 0.61),
      )
    }
    if (name === 'hand' || name === 'touch') {
      this.key(name === 'hand' ? 81 : 85, t, 1.3, 0.033, 'ice', 0.16)
      this.key(name === 'hand' ? 90 : 93, t + 0.084, 1.4, 0.019, 'bell', -0.26)
    }
  }
  fadeEnd(time: number) {
    this.master.gain.setValueAtTime(0.89, time - 1.45)
    this.master.gain.linearRampToValueAtTime(0, time - 0.02)
  }
  dispose() {
    this.master.disconnect()
    this.input.disconnect()
    this.impulse.disconnect()
  }
}
export class Sound {
  enabled = false
  private context?: AudioContext
  private score?: Score
  private deferred?: number
  private music?: HTMLAudioElement
  private mutedForMedia = false
  private file = ''
  private paused = false
  track(src: string) {
    if (this.file === src) return
    this.file = src
    if (this.music) {
      this.music.pause()
      this.music.removeAttribute('src')
      this.music.load()
      this.music = undefined
    }
    if (src) {
      const a = (this.music = new Audio(src))
      a.loop = true
      a.onerror = () => {
        if (this.music === a) {
          this.music = undefined
          this.file = ''
          this.score?.pump()
        }
      }
      if (this.enabled && !this.paused) this.playMusic()
    }
    this.duck(this.mutedForMedia)
  }
  private playMusic() {
    const a = this.music
    if (a)
      void a.play().catch(() => {
        if (this.music === a && this.enabled && !this.paused) {
          this.track('')
          this.score?.pump()
        }
      })
  }
  duck(flag: boolean) {
    this.mutedForMedia = flag
    this.score?.gain(this.enabled, flag ? 0.13 : 1)
    if (this.music) this.music.volume = flag ? 0.065 : 0.61
  }
  async toggle() {
    if (this.deferred) clearTimeout(this.deferred)
    if (!this.context) {
      this.context = new AudioContext()
      this.score = new Score(this.context)
    }
    this.enabled = !this.enabled
    this.duck(this.mutedForMedia)
    if (this.enabled) {
      try {
        if (this.music) this.playMusic()
        await this.context.resume()
        if (!this.music) this.score!.pump()
      } catch {
        this.enabled = false
      }
    } else {
      this.music?.pause()
      this.deferred = window.setTimeout(() => void this.context?.suspend(), 230)
    }
    return this.enabled
  }
  cue = (name: Cue) => {
    if (this.enabled) this.score?.cue(name)
  }
  tick() {
    if (this.enabled && !this.music && !this.paused) this.score?.pump()
  }
  pause(paused: boolean) {
    this.paused = paused
    if (!this.context || !this.enabled) return
    if (paused) this.music?.pause()
    else this.playMusic()
    if (paused) void this.context.suspend()
    else void this.context.resume()
  }
  dispose() {
    clearTimeout(this.deferred)
    this.music?.pause()
    this.music?.removeAttribute('src')
    this.score?.dispose()
    if (this.context) void this.context.close()
  }
}
