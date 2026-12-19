import test from 'node:test'
import assert from 'node:assert/strict'
import { Morph, Sequence } from '../src/core/sequence'
import { uniforms } from '../src/core/uniforms'
import { makeTree, MAX_SPARKS } from '../src/particles/grove'
import { Quality } from '../src/core/quality'
import { rng } from '../src/utils/math'
import { readFileSync } from 'node:fs'

test('six second cue sheet and replay with deterministic seek', () => {
  const values = uniforms(),
    events: string[] = []
  const s = new Sequence(values, (x) => events.push(x))
  s.update(0.62)
  assert.equal(values.uJoin.value, 0)
  s.update(1.4)
  assert.ok(values.uSwirl.value > 0.99)
  s.update(1.62)
  assert.equal(values.uJoin.value, 1)
  s.update(0.96)
  assert.ok(values.uBow.value > 0.1)
  s.update(1.5)
  assert.equal(s.intro, false)
  assert.equal(s.stage, 'tree')
  assert.equal(values.uRibbon.value, 1)
  assert.deepEqual(events, ['comet', 'gather', 'chord'])
  s.replay()
  s.update(0)
  for (const p of [values.uBow, values.uRibbon, values.uJoin, values.uSwirl, values.uWave])
    assert.equal(p.value, 0)
  assert.equal(s.dolly, 1.18)
  s.dispose()
})
test('morph conserves the value and velocity on a reversal', () => {
  const m = new Morph()
  m.go(1)
  m.update(0.64)
  const x = m.x,
    dx = m.speed
  m.go(0)
  m.update(0)
  assert.equal(m.x, x)
  assert.equal(m.speed, dx)
  assert.ok(Math.abs((m.update(0.000001) - x) / 0.000001 - dx) < 0.0001)
  m.update(2)
  assert.equal(m.x, 0)
  assert.equal(m.speed, 0)
  m.go(1)
  m.update(1.79)
  assert.equal(m.x, 1)
})
test('1000 rapid reversals settle without a position discontinuity', () => {
  const m = new Morph(),
    r = rng(187)
  for (let i = 0; i < 1000; i++) {
    const old = m.x,
      oldSpeed = m.speed
    m.go(1 - m.target)
    assert.equal(m.update(0), old)
    assert.equal(m.speed, oldSpeed)
    m.update(r() * 0.61)
    assert.ok(m.x > -0.02 && m.x < 1.02)
  }
  m.update(2)
  assert.equal(m.x, 0)
})
test('mid-intro dispersion, full cycle, idle state and burst', () => {
  const u = uniforms(),
    s = new Sequence(u)
  s.update(2.48)
  const before = u.uJoin.value
  s.set(false)
  s.update(0)
  assert.equal(u.uJoin.value, before)
  s.update(2)
  assert.equal(s.stage, 'drifting')
  assert.equal(u.uBow.value, 0)
  s.set(true)
  s.update(1.8)
  assert.equal(s.stage, 'tree')
  s.burst()
  assert.equal(s.clock, u.uFlash.value)
  s.dispose()
})
test('LOD switches with hysteresis and sustained frame times', () => {
  const q = new Quality(false, false)
  for (let i = 0; i < 90; i++) q.sample(0.05)
  assert.equal(q.tier, 1)
  for (let i = 0; i < 130; i++) q.sample(0.07)
  assert.equal(q.tier, 0)
  for (let i = 0; i < 1600; i++) q.sample(1 / 60)
  assert.equal(q.tier, 2)
  assert.equal(new Quality(true, false).tier, 1)
})
test('all buffers are finite, reduced budget includes all four crowns and quadrants', () => {
  const tree = makeTree()
  assert.equal(tree.params.length, MAX_SPARKS * 4)
  for (const a of Object.values(tree)) assert.ok(a.every(Number.isFinite))
  const bins = new Array(16).fill(0)
  for (let i = 0; i < 34000; i++) {
    const [x, y, z] = tree.position.subarray(i * 3, i * 3 + 3)
    const tier = y < -1.33 ? 0 : y < -0.12 ? 1 : y < 1.02 ? 2 : 3
    bins[tier * 4 + (x < 0 ? 1 : 0) + (z < 0 ? 2 : 0)]++
  }
  assert.ok(bins.every((x) => x > 240))
})
test('local model includes both detectors and both WASM variants', () => {
  const root = new URL('../public/vision/', import.meta.url)
  const model = readFileSync(new URL('hand_landmarker.task', root))
  assert.ok(model.includes('hand_detector.tflite') && model.includes('hand_landmarks_detector.tflite'))
  for (const n of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
    const b = readFileSync(new URL(n + '.wasm', root))
    assert.equal(b.subarray(0, 4).toString('hex'), '0061736d')
  }
})
