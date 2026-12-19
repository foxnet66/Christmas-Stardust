import { clamp } from '../utils/math'
import type { Shared } from '../core/uniforms'
import type { Sequence } from '../core/sequence'

export interface InputTarget {
  yaw: number
  tilt: number
  speed: number
  held: boolean
  idle: number
  wantedZoom: number
  u: Shared
  seq: Sequence
  trails: { move: (x: number, y: number) => void }
}
export function bindInput(
  canvas: HTMLCanvasElement,
  world: InputTarget,
  toggle: () => void,
  tap?: (x: number, y: number) => boolean,
  hover?: (x: number, y: number) => void,
) {
  const abort = new AbortController(),
    signal = abort.signal
  type Touch = {
    x: number
    y: number
    startX: number
    startY: number
    at: number
    t: number
    tap: boolean
  }
  const active = new Map<number, Touch>()
  const tapRadius = 5
  let lastTap = 0,
    lastX = 0,
    lastY = 0,
    pinch = 0,
    moved = 0
  const gap = () => {
    const [a, b] = active.values()
    return Math.hypot(b.x - a.x, b.y - a.y)
  }
  const coord = (e: PointerEvent) =>
    [(2 * e.clientX) / canvas.clientWidth - 1, 1 - (2 * e.clientY) / canvas.clientHeight] as const
  const zoom = (d: number) => {
    world.wantedZoom = clamp(world.wantedZoom * d, 0.75, 2.24)
    world.idle = 0
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      active.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        at: e.timeStamp,
        t: e.timeStamp,
        tap: true,
      })
      if (active.size > 1) {
        lastTap = 0
        pinch = gap()
        active.forEach((p) => (p.tap = false))
      }
      world.speed = world.idle = 0
      world.held = true
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      world.idle = 0
      const p = active.get(e.pointerId)
      if (active.size < 2) world.trails.move(...coord(e))
      if (!p) {
        hover?.(e.clientX, e.clientY)
        return
      }
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y
      const dt = clamp((e.timeStamp - p.t) * 0.001, 0.007, 0.083)
      p.x = e.clientX
      p.y = e.clientY
      p.t = e.timeStamp
      if (p.tap) {
        if (Math.hypot(p.x - p.startX, p.y - p.startY) <= tapRadius) return
        p.tap = false
        lastTap = 0
      }
      if (active.size > 1) {
        const next = gap()
        if (pinch > 8 && next > 8) zoom(next / pinch)
        pinch = next
        return
      }
      const delta = (dx * 5.6) / Math.min(canvas.clientWidth, canvas.clientHeight)
      world.yaw += delta
      world.tilt = clamp(world.tilt + (dy * 0.81) / canvas.clientHeight, -0.195, 0.38)
      world.speed = clamp(world.speed * 0.57 + (delta / dt) * 0.43, -4.1, 4.1)
      moved = e.timeStamp
    },
    { signal },
  )
  function release(e: PointerEvent) {
    const p = active.get(e.pointerId)
    if (!p) return
    active.delete(e.pointerId)
    if (active.size) return
    world.held = false
    if (e.timeStamp - moved > 75) world.speed = 0
    if (
      e.type !== 'pointerup' || !p.tap || e.timeStamp - p.at > 350 ||
      Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > tapRadius
    ) {
      lastTap = 0
      return
    }
    if (tap?.(e.clientX, e.clientY)) {
      lastTap = 0
      return
    }
    if (lastTap && e.timeStamp - lastTap < 327 && Math.hypot(e.clientX - lastX, e.clientY - lastY) < 37) {
      lastTap = 0
      toggle()
    } else {
      lastTap = e.timeStamp
      lastX = e.clientX
      lastY = e.clientY
      const [x, y] = coord(e)
      world.u.uClick.value.set(x, y, world.seq.clock, 1)
      world.seq.cue('touch')
    }
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(name, release, { signal })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1)
      zoom(Math.exp(-clamp(delta, -270, 270) * (e.ctrlKey ? 0.006 : 0.0011)))
    },
    { signal, passive: false },
  )
  window.addEventListener(
    'blur',
    () => {
      world.held = false
      world.speed = 0
      lastTap = 0
      active.clear()
    },
    { signal },
  )
  return () => {
    active.clear()
    world.held = false
    world.speed = 0
    abort.abort()
  }
}
