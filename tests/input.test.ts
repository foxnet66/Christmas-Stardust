import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bindInput } from '../src/interactions/input'
import { uniforms } from '../src/core/uniforms'
import { Sequence } from '../src/core/sequence'
class Surface extends EventTarget {
  clientWidth = 390
  clientHeight = 844
  setPointerCapture() {}
  feed(type: string, x: number, y: number, t: number, id = 1) {
    const e = new Event(type, { cancelable: true })
    Object.defineProperty(e, 'timeStamp', { value: t })
    Object.assign(e, { button: 0, pointerId: id, clientX: x, clientY: y })
    this.dispatchEvent(e)
  }
}
function setup() {
  const c = new Surface(),
    u = uniforms()
  const seq = new Sequence(u)
  const w = {
    u,
    seq,
    held: false,
    speed: 0,
    tilt: 0,
    yaw: 0,
    idle: 0,
    wantedZoom: 1,
    trails: { move: (x: number, y: number) => u.uPointer.value.set(x, y, 1) },
  }
  Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true })
  const release = bindInput(c as unknown as HTMLCanvasElement, w, () => seq.set(!seq.target))
  return {
    w,
    c,
    dispose() {
      release()
      seq.dispose()
      Reflect.deleteProperty(globalThis, 'window')
    },
  }
}
test('tap sends a local impulse, double tap toggles, disposing detaches input', () => {
  const { w, c, dispose } = setup()
  c.feed('pointerdown', 195, 422, 100)
  c.feed('pointerup', 195, 422, 120)
  assert.deepEqual(w.u.uClick.value.toArray(), [0, 0, 0, 1])
  c.feed('pointerdown', 195, 422, 200)
  c.feed('pointerup', 195, 422, 225)
  assert.equal(w.seq.target, false)
  dispose()
  c.feed('pointerdown', 100, 320, 600)
  assert.equal(w.held, false)
})
test('drag releases with inertia and pointer cancellation unlocks the scene', () => {
  const { w, c, dispose } = setup()
  c.feed('pointerdown', 80, 151, 5)
  c.feed('pointermove', 146, 171, 29)
  c.feed('pointerup', 146, 171, 31)
  assert.ok(w.yaw > 0 && w.speed > 0 && w.tilt > 0)
  c.feed('pointerdown', 106, 310, 110)
  c.feed('pointercancel', 76, 210, 120)
  assert.equal(w.held, false)
  dispose()
})
test('two-finger zoom consumes drag, wheel is bounded, no accidental double tap', () => {
  const { w, c, dispose } = setup()
  c.feed('pointerdown', 100, 200, 5)
  c.feed('pointerdown', 160, 200, 7, 2)
  c.feed('pointermove', 220, 200, 15, 2)
  c.feed('pointerup', 220, 200, 17, 2)
  c.feed('pointerup', 100, 200, 18)
  assert.equal(w.wantedZoom, 2)
  assert.equal(w.yaw, 0)
  assert.equal(w.seq.target, true)
  for (let i = 0; i < 18; i++)
    c.dispatchEvent(
      Object.assign(new Event('wheel', { cancelable: true }), { deltaY: -600, deltaMode: 0 }),
    )
  assert.equal(w.wantedZoom, 2.24)
  dispose()
})

test('drag interrupts a tap pair and rapid short swipes never toggle', () => {
  const { w, c, dispose } = setup()
  for (const [t, distance] of [[10, 0], [95, 32], [190, 0], [260, 6], [350, 6]]) {
    c.feed('pointerdown', 100, 200, t)
    c.feed('pointermove', 100 + distance, 200, t + 20)
    c.feed('pointerup', 100 + distance, 200, t + 35)
    assert.equal(w.seq.target, true)
  }
  dispose()
})
