import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { classify, Recognizer, type Hand } from '../src/gestures/recognition'
import { pickTarget, pointer, lockMs, type Target } from '../src/gestures/aim'
import { Journey } from '../src/keepsakes/journey'

const samples = JSON.parse(
  readFileSync(new URL('./fixtures/landmarks.json', import.meta.url), 'utf8'),
) as { name: string; pose: (Hand & { aspect: number; pose: string })[] }[]
const [fist, open, point, both, idle] = samples.map((s) => s.pose)
function playback() {
  const events: string[] = [],
    lines: number[] = [],
    rot: number[] = [],
    zoom: number[] = []
  const tracker = new Recognizer({
    trigger: (name) => events.push(name),
    stroke: (x) => lines.push(x),
    rotate: (d) => rot.push(d),
    zoom: (d) => zoom.push(d),
  })
  let ms = 0
  const give = (hands: Hand[], frames: number, aspect: number) => {
    for (let i = 0; i < frames; i++) tracker.update(hands, (ms += 66), aspect)
  }
  return { events, lines, rot, zoom, give }
}
test('seven detections on five MediaPipe fixture images', () => {
  let hits = 0
  for (const fixture of samples)
    for (const h of fixture.pose) {
      assert.equal(classify(h.points, h.aspect).pose, h.pose, fixture.name)
      assert.ok((h.confidence ?? 0) > 0.9)
      hits++
    }
  assert.equal(hits, 7)
})
test('open and fist require a deliberate hold, no idle or low-score trigger', () => {
  const p = playback()
  p.give(open.slice(0, 1), 3, open[0].aspect)
  p.give([], 8, 1)
  p.give([{ ...open[0], confidence: 0.5 }], 30, open[0].aspect)
  p.give(idle, 14, idle[0].aspect)
  assert.equal(p.events.length, 0)
  p.give(open.slice(0, 1), 36, open[0].aspect)
  p.give(fist, 36, fist[0].aspect)
  assert.deepEqual(p.events, ['open', 'fist'])
})
test('two hands take precedence and a held pose never retriggers', () => {
  const p = playback()
  p.give(both, 92, both[0].aspect)
  assert.deepEqual(p.events, ['both'])
  p.give([], 9, 1)
  p.give(both, 12, both[0].aspect)
  assert.deepEqual(p.events, ['both', 'both'])
})
test('pointing draws, a translated palm rotates without scattering', () => {
  const p = playback()
  p.give(point, 12, point[0].aspect)
  assert.ok(p.lines.length > 6)
  p.give([], 9, 1)
  for (let i = 0; i < 15; i++)
    p.give(
      [{ ...open[0], points: open[0].points.map((q) => ({ ...q, x: q.x - i * 0.034 })) }],
      1,
      open[0].aspect,
    )
  assert.ok(p.rot.length >= 6)
  assert.deepEqual(p.events, [])
})
test('synthetic pinch and lift drives zoom without opening the hand', () => {
  const p = playback(),
    h = structuredClone(open[0])
  h.points[4] = { ...h.points[8], x: h.points[8].x + 0.01 }
  for (let j = 0; j < 14; j++)
    p.give([{ ...h, points: h.points.map((q) => ({ ...q, y: q.y - j * 0.013 })) }], 1, h.aspect)
  assert.ok(p.zoom.length > 7 && p.zoom.every((v) => v > 1))
  assert.deepEqual(p.events, [])
})

type Context = 'tree' | 'photo' | 'gift' | 'blocked'
function viewer(initial: Context, canSelect = true) {
  const actions: string[] = []
  const zooms: number[] = []
  let context = initial
  let ms = 0
  const tracker = new Recognizer({
    context: () => context,
    trigger: (p) => actions.push('tree:' + p),
    stroke: () => actions.push('stroke'),
    rotate: () => actions.push('rotate'),
    zoom: (q) => zooms.push(q),
    confirm: () => {
      actions.push('confirm')
      return canSelect
    },
    swipe: (dir) => actions.push('swipe:' + dir),
    close: () => actions.push('close'),
    heart: () => actions.push('heart'),
  })
  return {
    actions,
    zooms,
    tracker,
    mode: (m: Context) => (context = m),
    give: (hands: Hand[], frames: number, aspect = open[0].aspect) => {
      for (let i = 0; i < frames; ++i) tracker.update(hands, (ms += 66), aspect)
    },
  }
}
const move = (h: Hand, x: number, y = 0) => ({
  ...h,
  points: h.points.map((q) => ({ ...q, x: q.x + x, y: q.y + y })),
})
const pinch = structuredClone(open[0])
pinch.points[4] = { ...pinch.points[8], x: pinch.points[8].x + 0.012 }
const heart = [-1, 1].map((sign) => {
  const h = structuredClone(point[0])
  for (const [i, x, y] of [
    [0, 0.3, 0.66],
    [4, 0.015, 0.58],
    [5, 0.17, 0.44],
    [6, 0.11, 0.29],
    [8, 0.01, 0.34],
    [9, 0.22, 0.45],
    [17, 0.32, 0.49],
  ]) {
    h.points[i] = { x: 0.5 + sign * x, y }
  }
  return h
})

test('pinch confirms once across flight, releases to allow a second confirmation for opening', () => {
  const v = viewer('tree')
  v.give([pinch], 4)
  v.mode('blocked')
  v.give([pinch], 10)
  v.mode('gift')
  for (let i = 0; i < 18; i++) v.give([move(pinch, 0, i * 0.014)], 1)
  assert.deepEqual(v.actions, ['confirm'])
  v.give(point, 8, point[0].aspect)
  v.give([pinch], 20)
  assert.deepEqual(v.actions, ['confirm', 'confirm'])
  assert.deepEqual(v.zooms, [])
})
test('missing pinch target leaves normal tree zoom intact until release', () => {
  const v = viewer('tree', false)
  for (let i = 0; i < 12; i++) v.give([move(pinch, 0, i * 0.01)], 1)
  assert.deepEqual(v.actions, ['confirm'])
  assert.ok(v.zooms.length > 6 && v.zooms.every((v) => v < 1))
})
test('modal palm hold closes once and cannot scatter the tree after closing', () => {
  for (const m of ['gift', 'photo'] as const) {
    const v = viewer(m)
    v.give([open[0]], 6)
    assert.deepEqual(v.actions, [])
    v.give([open[0]], 8)
    v.mode('blocked')
    v.give([open[0]], 5)
    v.mode('tree')
    v.give([open[0]], 22)
    assert.deepEqual(v.actions, ['close'])
    v.give([], 6)
    v.give([open[0]], 10)
    assert.deepEqual(v.actions, ['close', 'tree:open'])
  }
})
test('photo swipes are mirrored, debounced, and never rotate the tree', () => {
  const v = viewer('photo')
  for (let i = 0; i < 12; i++) v.give([move(open[0], -0.32 + 0.03 * i)], 1)
  v.give([], 12)
  for (let i = 0; i < 12; i++) v.give([move(open[0], -0.03 * i)], 1)
  assert.deepEqual(v.actions, ['swipe:1', 'swipe:-1'])
  assert.deepEqual(v.zooms, [])
})
test('two-hand span drives photo zoom and ignores hand ordering and short tracking dropouts', () => {
  const v = viewer('photo')
  for (let i = 0; i < 15; i++) {
    const hands = [move(both[0], -0.18 + i * 0.012), move(both[1], 0.18 - i * 0.012)]
    v.give(i % 2 ? hands.reverse() : hands, 1)
  }
  assert.ok(v.zooms.length > 7 && v.zooms.every((q) => q > 1))
  v.give(both, 8)
  v.give([both[0]], 2)
  v.zooms.length = 0
  for (let i = 0; i < 15; i++) v.give([move(both[0], -i * 0.012), move(both[1], i * 0.012)], 1)
  assert.ok(v.zooms.length > 7 && v.zooms.every((q) => q < 1))
  assert.deepEqual(v.actions, [])
})
test('two-hand heart needs contact and a deliberate hold, outranks zoom and does not repeat', () => {
  for (const m of ['tree', 'photo', 'gift'] as const) {
    const v = viewer(m)
    v.give(heart, 4, 1)
    v.give([], 6)
    assert.deepEqual(v.actions, [])
    for (let i = 0; i < 30; i++) v.give(i % 2 ? [...heart].reverse() : heart, 1, 1)
    assert.deepEqual(v.actions, ['heart'])
    assert.deepEqual(v.zooms, [])
    v.mode('blocked')
    v.give(heart, 10, 1)
    v.mode('tree')
    v.give(heart, 16, 1)
    assert.deepEqual(v.actions, ['heart'])
    v.give([], 6)
    v.give([move(heart[0], -0.09), move(heart[1], 0.09)], 14, 1)
    assert.deepEqual(v.actions, ['heart'])
  }
})
test('blocked view discards tracking events, gift view suppresses global actions', () => {
  const v = viewer('blocked')
  for (const set of [both, heart, [open[0]], fist, point, [pinch]]) v.give(set, 20, 1)
  v.mode('gift')
  v.give(fist, 20, fist[0].aspect)
  v.give(both, 15)
  v.give(point, 14, point[0].aspect)
  assert.deepEqual(v.actions, [])
  assert.deepEqual(v.zooms, [])
})
test('a pinch started during flight requires release and a new gesture before opening', () => {
  const v = viewer('blocked')
  v.give([pinch], 4)
  v.mode('gift')
  v.give([pinch], 13)
  assert.deepEqual(v.actions, [])
  v.give([], 7)
  v.give([pinch], 6)
  assert.deepEqual(v.actions, ['confirm'])
})

test('slow pinch travel accumulates at different camera sample rates', () => {
  for (const dt of [40, 66, 92, 140]) {
    const v = viewer('tree', false)
    for (let i = 0; i < 65; i++)
      v.tracker.update([move(pinch, 0, -i * 0.001)], (i + 1) * dt, open[0].aspect)
    const total = v.zooms.reduce((a, x) => a * x, 1)
    assert.ok(total > 1.26 && total < 1.32, String(total))
  }
})
test('tiny palm jitter does not move the tree', () => {
  const v = viewer('tree', false)
  for (let i = 0; i < 80; i++) v.give([move(pinch, 0, i % 2 ? 0.001 : -0.001)], 1)
  assert.deepEqual(v.zooms, [])
})
test('two-hand tree scaling takes priority over burst until hands release', () => {
  const v = viewer('tree')
  for (let i = 0; i < 16; i++)
    v.give([move(both[0], -0.15 + i * 0.01), move(both[1], 0.15 - i * 0.01)], 1)
  v.give(both, 15)
  assert.ok(v.zooms.length > 7 && v.zooms.every((x) => x > 1))
  assert.deepEqual(v.actions, [])
  v.give([], 7)
  v.give(both, 12)
  assert.deepEqual(v.actions, ['tree:both'])
})

test('a short tracking loss during retraction preserves direction and suppresses scatter', () => {
  for (const step of [0.034, 0.009, -0.015]) {
    const p = playback()
    const give = (i: number, frames = 1) => p.give([move(open[0], step * i)], frames, open[0].aspect)
    for (let i = 0; i <= 10; ++i) give(i)
    give(10, 16)
    p.give([], 5, 1)
    give(10, 14)
    for (let i = 9; i >= 0; --i) give(i)
    give(0, 25)
    assert.deepEqual(p.events, [])
    assert.ok(p.rot.length && p.rot.every(x => x * step < 0))
    p.give([], 16, 1)
    p.rot.length = 0
    for (let i = 10; i >= 0; --i) give(i)
    assert.ok(p.rot.length && p.rot.every(x => x * step > 0))
    p.give(fist, 10, fist[0].aspect)
    give(0, 32)
    assert.equal(p.events.filter(e => e === 'open').length, 1)
  }
})

test('very slow palm travel rotates instead of triggering scatter at the hold timeout', () => {
  const v = viewer('tree')
  for (let i = 0; i < 18; i++) v.give([move(open[0], (i - 17) * 0.003)], 1)
  v.give([open[0]], 20)
  assert.ok(v.actions.includes('rotate'))
  assert.ok(!v.actions.includes('tree:open'))
})

test('the remaining palm after two-hand zoom cannot scatter the tree or close a photo', () => {
  for (const mode of ['tree', 'photo'] as const) {
    const v = viewer(mode)
    for (let i = 0; i < 15; i++)
      v.give([move(both[0], -0.14 + i * 0.01), move(both[1], 0.14 - i * 0.01)], 1)
    assert.ok(v.zooms.length > 5)
    v.give([both[0]], 23)
    assert.ok(!v.actions.includes('tree:open') && !v.actions.includes('close'))
    v.give([], 16)
    v.give([open[0]], 14)
    assert.ok(v.actions.includes(mode === 'tree' ? 'tree:open' : 'close'))
  }
})

test('closing fingertips alone does not zoom and releasing a pinch cannot scatter', () => {
  const v = viewer('tree', false)
  v.give([open[0]], 4)
  v.give([pinch], 16)
  assert.deepEqual(v.zooms, [])
  for (let i = 1; i <= 10; i++) v.give([move(pinch, 0, i * 0.01)], 1)
  assert.ok(v.zooms.some(q => q < 1))
  v.give([move(open[0], 0, 0.1)], 24)
  assert.ok(!v.actions.includes('tree:open'))
})

test('pinch held through a tracking gap at gift arrival cannot open the lid', () => {
  const v = viewer('tree')
  v.give([pinch], 5)
  v.mode('blocked')
  v.give([pinch], 8)
  v.give([], 5)
  v.mode('gift')
  v.give([pinch], 14)
  assert.deepEqual(v.actions, ['confirm'])
  v.give(point, 7)
  v.give([pinch], 10)
  assert.deepEqual(v.actions, ['confirm', 'confirm'])
})

test('a selection pinch does not disable a deliberate palm close on the new photo', () => {
  const v = viewer('tree')
  v.give([pinch], 4)
  v.mode('blocked')
  v.give([pinch], 12)
  v.mode('photo')
  v.give([open[0]], 22)
  assert.deepEqual(v.actions, ['confirm', 'close'])
})

// Project recorded hand geometry into a portrait front camera without stretching fingers.
function portrait(h: Hand & { aspect: number }, x = .5, y = .5): Hand {
  const centre = h.points[9]
  return {
    confidence: h.confidence,
    points: h.points.map(p => ({
      x: x + (p.x - centre.x) * h.aspect * .45 / .75,
      y: y + (p.y - centre.y) * .45,
      z: ((p.z ?? 0) * h.aspect * .45) / .75,
    })),
  }
}

function phone(mode: Context, dt = 66) {
  let time = 0, rotation = 0, zoom = 1
  const events: string[] = []
  const tracker = new Recognizer({
    context: () => mode,
    trigger: pose => events.push(pose),
    close: () => events.push('close'),
    swipe: dir => events.push('swipe' + dir),
    rotate: delta => rotation += delta,
    zoom: factor => zoom *= factor,
    stroke: () => events.push('point'),
    heart: () => events.push('heart'),
  }, true)
  return {
    give: (...hands: Hand[]) => tracker.update(hands, time += dt, .75),
    events,
    values: () => ({ rotation, zoom }),
  }
}
test('mobile: deliberate palm hold tolerates a single camera shake', () => {
  const p = phone('tree')
  for (let i = 0; i < 18; i++) p.give(portrait(open[0], i === 4 ? .527 : .5))
  assert.deepEqual(p.events, ['open'])
})
test('mobile: short swipe flips once, without closing', () => {
  const p = phone('photo')
  for (let i = 0; i <= 6; ++i) p.give(portrait(open[0], .44 + i * .02))
  for (let i = 0; i < 15; i++) p.give(portrait(open[0], .56))
  assert.deepEqual(p.events, ['swipe1'])
})
test('mobile: small pinch lift and compact two-hand span have enough travel', () => {
  const p = phone('tree')
  const h = { ...pinch, aspect: open[0].aspect }
  for (let i = 0; i <= 10; i++) p.give(portrait(h, .5, .55 - i * .004))
  assert.ok(p.values().zoom > 1.22)
  const pair = phone('photo')
  for (let i = 0; i < 9; i++) pair.give(portrait(both[0], .66 + i * .002), portrait(both[0], .34 - i * .002))
  assert.ok(pair.values().zoom > 1.135)
})
test('mobile: turn at different frame rates stays responsive through a stop', () => {
  for (const dt of [42, 83, 125, 166]) {
    const p = phone('tree', dt)
    for(let ms=0;ms<=500;ms+=dt) p.give(portrait(open[0], .44 + ms * .00024))
    for(let i=0;i<17;i++) p.give(portrait(open[0],.56))
    assert.ok(p.values().rotation < -.68)
    assert.deepEqual(p.events,[])
  }
})

test('mobile: fingertip contact with depth noise still selects, a fist never pinches', () => {
  const actions: string[] = []
  const tracker = new Recognizer({
    trigger: v => actions.push(v),
    confirm: () => { actions.push('select'); return true },
    rotate() {}, stroke() {}, zoom() {}
  }, true)
  const h = portrait({ ...pinch, aspect: open[0].aspect })
  const palm = Math.hypot(h.points[9].x - h.points[0].x,(h.points[9].y - h.points[0].y) / .75)
  h.points[4].z = (h.points[8].z ?? 0) + palm * .88
  for (let i=0; i<14; i++) tracker.update([h], i*66, .75)
  assert.deepEqual(actions,['select'])
  tracker.reset()
  for (let i=0; i<14; i++) tracker.update([portrait(fist[0])], i*66, .75)
  assert.deepEqual(actions,['select','fist'])
})

test('mobile: pair release and pinch release never scatter, fresh palm still works', () => {
  const p = phone('tree')
  for (let i=0; i<10; ++i) p.give(portrait(both[0],.68+i*.006), portrait(both[1],.32-i*.006))
  for (let i=0; i<18; ++i) p.give(portrait(both[0],.734))
  for (let i=0; i<10; ++i) p.give(portrait({ ...pinch,aspect:open[0].aspect },.5,.55-i*.01))
  for (let i=0; i<18; ++i) p.give(portrait(open[0],.5,.46))
  assert.deepEqual(p.events,[])
  for (let i=0; i<17; ++i) p.give()
  for (let i=0; i<17; ++i) p.give(portrait(open[0]))
  assert.deepEqual(p.events,['open'])
})

test('a palm returning after a wave never unwinds the tree, even after a long pause', () => {
  for (const mobile of [false, true]) for (const dt of [42, 66, 92, 125, 166]) {
    for (const sign of [-1, 1]) for (const pause of [0, 400, 3500]) {
      const angles: number[] = [], actions: string[] = []
      let time = 0, lastActive = 0
      const r = new Recognizer({
        holdRotation: () => { lastActive = time },
        rotate: delta => angles.push(delta * sign),
        trigger: pose => actions.push(pose),
        zoom() {}, stroke() {},
      }, mobile)
      const frame = (x: number, y = 0) =>
        r.update([move(open[0], -sign * x, y)], time += dt, open[0].aspect)
      const sum = () => angles.reduce((a, d) => a + d, 0)
      for (let i = 0; i <= 10; i++) frame(i * .025)
      for (let ms = 0; ms < pause; ms += dt) frame(.25)
      assert.equal(lastActive, time, 'a held palm must keep idle rotation paused')
      const peak = sum()
      for (let i = 9; i >= -2; i--) frame(i * .025, (10-i) * .008)
      for (let i = 0; i < 12; i++) frame(-.05 + (i % 2) * .003)
      assert.ok(peak > .8 && angles.every(a => a > 0), JSON.stringify({ mobile, dt, sign, pause, angles }))
      if (pause >= 400) assert.ok(sum() - peak < .02)
      const after = sum()
      for (let i = 0; i <= 10; i++) frame(i * .025)
      assert.ok(sum() - after > .8, 'a second outward wave should add rotation')
      assert.deepEqual(actions, [])
    }
  }
})

test('retracting with folded fingers cannot rotate, reopening allows a deliberate opposite wave', () => {
  const p = playback()
  const wave = (sign: number) => {
    for (let i = 0; i <= 10; i++) p.give([move(open[0], sign * i * .02)], 1, open[0].aspect)
  }
  wave(1)
  p.give([move(open[0], .2)], 9, open[0].aspect)
  assert.ok(p.rot.length && p.rot.every(d => d < 0))
  p.rot.length = 0
  for (let i = 0; i < 10; i++) p.give([move(idle[0], .2 - i * .04)], 1, idle[0].aspect)
  assert.deepEqual(p.rot, [])
  p.give([open[0]], 4, open[0].aspect)
  wave(-1)
  assert.ok(p.rot.length && p.rot.every(d => d > 0))
  assert.deepEqual(p.events, [])
})

test('horizontal waves cannot zoom or select on fingertip overlap, even when already pinched', () => {
  for (const mobile of [false, true]) for (const dt of [42, 66, 92, 166]) {
    for (const sign of [-1, 1]) for (const startPinched of [false, true]) {
      const actions: string[] = [], turns: number[] = []
      const r = new Recognizer({
        trigger: name => actions.push(name), stroke() {},
        rotate: d => turns.push(d), zoom: () => actions.push('zoom'),
        confirm: () => { actions.push('select'); return false },
      }, mobile)
      for (let i = 0; i < 24; i++) {
        const contact = startPinched || (i >= 5 && i <= 9) || (i >= 16 && i <= 19)
        const offset = Math.min(i, 23-i)
        r.update([move(contact ? pinch : open[0], -.022 * offset, sign * .009 * offset)], (i+1)*dt, open[0].aspect)
      }
      assert.deepEqual(actions, [], JSON.stringify({mobile, dt, sign, startPinched}))
      if (!startPinched) assert.ok(turns.length && turns.every(d => d > 0))
    }
  }
})

test('a passing or resting second hand cannot turn a wave into a zoom', () => {
  for (const dt of [42, 66, 125, 166]) for (const duration of [2, 5, 24]) {
    const actions: string[] = [], turns: number[] = []
    const r = new Recognizer({
      trigger: p => actions.push(p), stroke() {}, rotate: d => turns.push(d),
      zoom: () => actions.push('zoom'),
    })
    for (let i = 0; i < 24; i++) {
      const a = move(open[0], -.022 * Math.min(i, 23-i))
      const visible = duration === 24 || (i >= 6 && i < 6 + duration)
      const b = move(open[1], i % 2 ? .001 : -.001)
      r.update(visible ? (i % 2 ? [a,b] : [b,a]) : [a], (i+1)*dt, open[0].aspect)
    }
    assert.deepEqual(actions, [], JSON.stringify({dt,duration}))
    if (duration < 24) assert.ok(turns.length && turns.every(d => d > 0))
  }
})

test('a deliberate pinch or two-hand stretch can take over after waving', () => {
  for (const pair of [false, true]) {
    const v = viewer('tree',false)
    for (let i=0; i<10; i++) v.give([move(open[0], -.02*i)], 1)
    assert.ok(v.actions.includes('rotate'))
    v.actions.length = 0
    if (pair) {
      for (let i=0; i<12; i++)
        v.give([move(open[0], -.18+i*.008), move(open[1], -i*.008)], 1)
    } else {
      v.give([move(pinch, -.18)], 9)
      assert.deepEqual(v.zooms, [])
      for (let i=0; i<10; i++) v.give([move(pinch, -.18, -i*.012)], 1)
    }
    assert.ok(v.zooms.length >= 5 && v.zooms.every(x => x > 1))
    assert.ok(!v.actions.includes('tree:both') && !v.actions.includes('tree:open'))
  }
})

test('one continuous open palm turns both ways across the starting point without recoil', () => {
  for (const mobile of [false, true]) for (const dt of [42, 66, 92, 166]) {
    for (const sign of [-1, 1]) {
      let time = 0, yaw = 0
      const extras: string[] = []
      const r = new Recognizer({
        rotate: d => { yaw += sign*d }, zoom: () => extras.push('zoom'),
        trigger: pose => extras.push(pose), stroke() {},
      }, mobile)
      const frame = (x: number) => r.update([move(open[0], -.25 - sign*x)], time += dt, open[0].aspect)
      frame(0)
      for (const side of [1, -1, 1]) {
        const start = yaw
        for (let i = 1; i <= 10; i++) frame(side*i*.02)
        for (let i = 0; i < 9; i++) frame(side*.2)
        assert.ok((yaw - start) * side > .55, JSON.stringify({dt, sign, side, start, yaw}))
        const peak = yaw
        for (let i = 9; i >= 0; i--) frame(side*i*.02)
        assert.ok(Math.abs(yaw-peak) < .01)
      }
      assert.deepEqual(extras, [])
    }
  }
})

test('a short rest after pulling back sets a fresh origin even near the edge', () => {
  const p = playback()
  const frame = (x: number, count = 1) => p.give([move(open[0], -x)], count, open[0].aspect)
  for (let i=0; i<=12; i++) frame(i*.03)
  for (let i=11; i>=6; i--) frame(i*.03)
  frame(.18, 8)
  assert.ok(p.rot.every(d => d>0))
  p.rot.length = 0
  for (let i=5; i>=0; i--) frame(i*.03)
  assert.ok(p.rot.length && p.rot.every(d => d<0))
  assert.deepEqual(p.zoom, [])
  assert.deepEqual(p.events, [])
})

test('desktop mirror reports the live hand, neutral marker, both turn labels and loss of tracking', () => {
  const labels = new Set<string>()
  let count = 0, origin: number | undefined
  const tracker = new Recognizer({
    tracking: label => labels.add(label),
    landmarks: (hands, _aspect, x) => { count = hands.length; origin = x },
    trigger() {}, stroke() {}, zoom() {}, rotate() {},
  })
  let ms = 0
  for (const sign of [1, -1]) {
    for (let i=0; i<=10; i++)
      tracker.update([move(open[0], -.25 + sign*i*.02)], ms+=66, open[0].aspect)
    assert.equal(count, 1)
    assert.ok(origin !== undefined && Math.abs(origin - .5) < .08)
    for (let i=9; i>=0; i--)
      tracker.update([move(open[0], -.25 + sign*i*.02)], ms+=66, open[0].aspect)
  }
  assert.ok(labels.has('← 向左旋转') && labels.has('向右旋转 →'))
  tracker.update([], ms+400)
  assert.equal(count, 0)
  assert.equal(origin, undefined)
  assert.ok(labels.has('请将手移入画面'))
})

test('hand targeting snaps to a visible item and tolerates edge jitter without trapping the cursor', () => {
  const gift: Target = { kind: 'gift', index: 0, x: 100, y: 200, w: 34, h: 34 }
  const photo: Target = { ...gift, kind: 'photo', x: 165 }
  assert.equal(pickTarget([gift, photo], 62, 200), gift)
  assert.equal(pickTarget([gift, photo], 50, 200, gift), gift)
  assert.equal(pickTarget([gift, photo], 36, 200, gift), undefined)
  assert.equal(pickTarget([gift, photo], 151, 200, gift), photo)
  assert.equal(pickTarget([], 100, 200, gift), undefined)
})

for (const mobile of [false, true]) {
  test((mobile ? 'phone' : 'desktop') + ' lower gift stays locked during pinch, then opens only after release', () => {
    const w = mobile ? 390 : 1440, h = mobile ? 844 : 900
    const hand = move(point[0], 0, .24)
    const ref = pointer(hand.points, mobile)
    assert.ok(hand.points[0].y < 1 && (1 - ref.y) / 2 > .7)
    const gift: Target = { kind: 'gift', index: 0, x: (1 + ref.x)*w/2, y: (1 - ref.y)*h/2 - 24, w: 36, h: 32 }
    for (const steps of [2, 6, 8]) {
      const j = new Journey()
      let lock: Target | undefined, now = 0, renewed = 0
      const tracker = new Recognizer({
        context: () => j.context,
        targeting: () => !!lock,
        holdTarget: () => { renewed = now },
        clearAim: () => { lock = undefined },
        stroke: (x, y) => {
          lock = pickTarget([gift], (1+x)*w/2, (1-y)*h/2, lock)
          renewed = now
        },
        confirm: () => lock ? j.select(lock) : j.unwrap(),
        rotate: () => assert.fail('unexpected rotation'),
        zoom: () => assert.fail('unexpected zoom'),
        trigger: () => assert.fail('unexpected pose'),
      }, mobile)
      let ms = 0
      function feed(amount: number, count = 1) {
        const points = structuredClone(hand.points)
        for (const axis of ['x','y','z'] as const) {
          const a = points[4][axis] ?? 0, b = points[8][axis] ?? 0
          points[4][axis] = a + (b-a) * amount * .38
          points[8][axis] = b - (b-a) * amount * .62
        }
        for (let i = 0; i < count; i++) {
          now += 190 // simulate delayed delivery while rendering
          if (now - renewed > lockMs) lock = undefined
          tracker.update([{ points }], ms += 66, point[0].aspect)
        }
      }
      feed(0, 8)
      assert.equal(lock, gift)
      for (let i = 1; i <= steps; i++) feed(i/steps)
      feed(1, 5)
      assert.equal(j.phase, 'fly')
      j.step(1)
      feed(1, 10)
      assert.equal(j.phase, 'inspect')
      feed(0, 9)
      feed(1, 8)
      assert.equal(j.phase, 'opening')
    }
  })
}
