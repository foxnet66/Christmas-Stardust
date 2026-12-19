import { clamp } from '../utils/math'

export type Landmark = { x: number; y: number; z?: number }
export type Hand = { points: Landmark[]; confidence?: number }
export type Intent = 'open' | 'fist' | 'both' | 'point' | 'pinch' | 'idle'
export type GestureContext = 'tree' | 'photo' | 'gift' | 'blocked'
export interface Feedback {
  context?: () => GestureContext
  confirm?: () => boolean
  swipe?: (direction: number) => void
  close?: () => void
  heart?: () => void
  trigger: (pose: 'both' | 'fist' | 'open') => void
  stroke: (x: number, y: number) => void
  rotate: (radians: number) => void
  holdRotation?: () => void
  zoom: (factor: number) => void
  hint?: () => void
  tracking?: (label: string) => void
}
const length = (a: Landmark, b: Landmark, aspect: number) =>
  Math.hypot((a.x - b.x) * aspect, a.y - b.y, ((a.z || 0) - (b.z || 0)) * aspect * 0.54)
export function classify(p: Landmark[], aspect = 1, wasPinching = false, mobile = false) {
  const dist = (i: number, j: number) => length(p[i], p[j], aspect)
  const scale = Math.max(0.025, dist(5, 17), dist(0, 9) * 0.89)
  const extended = [8, 12, 16, 20].map(
    (i) =>
      dist(i, 0) > dist(i - 2, 0) * 1.16 && dist(i, i - 3) > 0.8 * (dist(i, i - 2) + dist(i - 2, i - 3)),
  )
  const count = extended.filter(Boolean).length
  // When the fingertips overlap in the front view the inferred depth
  // becomes noisy. Still require actual proximity in the image plane.
  const tipGap = mobile
    ? Math.hypot((p[4].x-p[8].x)*aspect, p[4].y-p[8].y, ((p[4].z ?? 0)-(p[8].z ?? 0))*aspect*.3)
    : dist(4,8)
  const gap = tipGap / scale
  let pose: Intent = 'idle'
  if (gap < (wasPinching ? 0.78 : 0.39) && (dist(8, 0) > 1.12 * scale || count > 0 || wasPinching))
    pose = 'pinch'
  else if (count >= 4 && gap > 0.55) pose = 'open'
  else if (count === 0 && dist(8, 0) < 1.46 * scale && dist(12, 0) < 1.42 * scale) pose = 'fist'
  else if (count === 1 && extended[0]) pose = 'point'
  return { pose, gap }
}
// Tip contact and the negative space between the two palms distinguish
// a two-hand heart from prayer hands or two pinches. Use image-plane
// distances for comparisons between hands (z is local to each wrist).
export function heartShape(a: Landmark[], b: Landmark[], aspect: number) {
  const dist = (p: Landmark, q: Landmark) => Math.hypot((p.x - q.x) * aspect, p.y - q.y)
  const palm = (p: Landmark[]) => Math.max(dist(p[5], p[17]), dist(p[0], p[9]))
  const sa = palm(a),
    sb = palm(b),
    unit = (sa + sb) * 0.5
  if (unit < 0.035 || Math.min(sa, sb) < 0.5 * Math.max(sa, sb)) return false
  if (dist(a[8], b[8]) > 0.49 * unit || dist(a[4], b[4]) > 0.52 * unit) return false
  const top = (a[8].x + b[8].x) * 0.5
  const base = (a[4].x + b[4].x) * 0.5
  const height = ((a[4].y + b[4].y - a[8].y - b[8].y) * 0.5) / unit
  return (
    height > 0.4 &&
    height < 1.96 &&
    Math.abs(top - base) * aspect < 0.62 * unit &&
    (a[9].x - top) * (b[9].x - top) < 0 &&
    Math.abs(a[9].x - b[9].x) * aspect > 0.91 * unit &&
    Math.abs(a[6].x - b[6].x) * aspect > 0.54 * unit &&
    a[6].y < a[8].y + 0.23 * unit &&
    b[6].y < b[8].y + 0.23 * unit
  )
}
function span(a: Landmark[], b: Landmark[], aspect: number) {
  return Math.hypot(
    (a[9].x + a[0].x - b[9].x - b[0].x) * 0.5 * aspect,
    (a[9].y + a[0].y - b[9].y - b[0].y) * 0.5,
  )
}
export class Recognizer {
  private context: GestureContext = 'tree'
  private heartSince = -1
  private pinchChecked = false
  private waitFor: 'open' | 'pinch' | 'heart' | null = null
  private released = -1
  private pairUntil = 0
  private lastSpan = 0
  private smoothSpan = 0
  private readonly path: { x: number; y: number; ms: number }[] = []
  private swipeUntil = 0
  private prior: Landmark[] = []
  private recent = 0
  private mark = 0
  private stillAt = 0
  private allowed = 0
  private lastX = 0
  private pinchY = 0
  private pinchGap = 0
  private scaling = false
  private intent: Intent = 'idle'
  private locked: Intent = 'idle'
  private velocity = 0
  private palmStartX = 0
  private palmClaimed = false
  private relaxedAt = -1
  private travelSign = 0
  private turnDirection = 0
  private turnX = 0
  private turnAnchor = 0
  private returning = false
  constructor(private feedback: Feedback, private mobile = false) {}
  private signal(label: string) {
    if (this.mobile) this.feedback.tracking?.(label)
  }
  private forgetTracking() {
    this.path.length = 0
    this.pinchChecked = this.scaling = false
    this.heartSince = -1
    this.smoothSpan = this.lastSpan = 0
    this.intent = this.locked = 'idle'
    this.prior = []
    this.velocity = this.travelSign = 0
  }
  reset() {
    this.forgetTracking()
    this.recent = this.mark = this.stillAt = this.allowed = 0
    this.pairUntil = this.swipeUntil = 0
    this.palmClaimed = false
    this.turnDirection = 0
    this.relaxedAt = -1
    this.waitFor = null
  }
  // A single pose must not carry an action into another view. In particular
  // the palm closing a letter must not immediately scatter the tree.
  private consume(pose: 'open' | 'pinch' | 'heart') {
    this.waitFor = pose
    this.released = -1
    this.feedback.hint?.()
  }
  // Use a one-way stroke while the same open palm is tracked. The peak
  // becomes a trough on the return leg. Require fresh outward travel to
  // start the next stroke so jitter at either end cannot accumulate yaw.
  private turn() {
    const distance = this.turnX - this.turnAnchor
    if (!this.turnDirection) {
      if (Math.abs(distance) < (this.mobile ? 0.012 : 0.015)) return
      this.turnDirection = Math.sign(distance)
      this.returning = false
    }
    this.feedback.holdRotation?.()
    const advance = distance * this.turnDirection
    if (advance < -0.022) this.returning = true
    if (this.returning && advance < 0) this.turnAnchor = this.turnX
    if (advance < (this.returning ? 0.025 : 0.002)) return
    this.returning = false
    this.turnAnchor = this.turnX
    this.feedback.rotate(clamp(distance * (this.mobile ? 7.8 : 5.1), -0.54, 0.54))
  }
  private photoSwipe(x: number, y: number, ms: number) {
    if (ms < this.swipeUntil) return
    // A rolling window can see a swipe beginning just before a sample
    // boundary. Require both displacement and a nearly horizontal stroke.
    while (this.path.length && ms - this.path[0].ms > 470) this.path.shift()
    const from = this.path.find((p) => {
      const dx = Math.abs(x - p.x),
        dy = Math.abs(y - p.y)
      return ms - p.ms >= 70 && dx > (this.mobile ? 0.092 : 0.14) && dy < 0.16 && dx > 1.45 * dy
    })
    if (!from) {
      this.path.push({ x, y, ms })
      return
    }
    this.swipeUntil = ms + 700
    this.path.length = 0
    this.signal(x < from.x ? '下一张' : '上一张')
    this.feedback.swipe?.(x < from.x ? 1 : -1)
    this.feedback.hint?.()
  }
  private scalePair(a: Landmark[], b: Landmark[], aspect: number, alpha: number) {
    const distance = span(a, b, aspect)
    if (distance < 0.08) {
      this.smoothSpan = this.lastSpan = 0
      return
    }
    if (!this.smoothSpan) this.smoothSpan = this.lastSpan = distance
    this.smoothSpan += alpha * (distance - this.smoothSpan)
    const scale = this.smoothSpan / this.lastSpan
    // First clear a jitter band, then keep small increments and any
    // unapplied travel from a fast movement for the following samples.
    if (Math.abs(scale - 1) < (this.scaling ? 0.006 : this.mobile ? 0.018 : 0.023)) return
    this.scaling = true
    this.palmClaimed = true
    this.relaxedAt = -1
    const step = clamp(scale, 0.85, 1.18)
    this.signal(step > 1 ? '双手放大' : '双手缩小')
    this.feedback.zoom(step ** (this.mobile ? 1.62 : 1.32))
    this.lastSpan *= step
  }
  update(hands: Hand[], ms: number, aspect = 1) {
    const context = this.feedback.context?.() ?? 'tree'
    if (this.context !== context) {
      if (context === 'photo' || context === 'gift') this.palmClaimed = false
      this.turnDirection = 0
      this.context = context
      this.forgetTracking()
      this.stillAt = ms
    }
    const ok = hands.filter(
      (h) =>
        // MediaPipe has already checked hand presence. Its handedness score
        // measures left vs right and is not a landmark quality measure.
        (h.confidence === undefined || h.confidence >= 0.68) &&
        h.points.length === 21 &&
        h.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z ?? 0)),
    )
    // A brief tracking loss while waving must not arm scatter again.
    if (ms - this.recent > 850) {
      this.palmClaimed = false
      this.turnDirection = 0
    }
    if (ms - this.recent > 280) {
      this.relaxedAt = -1
      this.forgetTracking()
      // Keep a consumed pinch across a short dropout during a gift flight.
      if (this.waitFor !== 'pinch' || ms - this.recent >= 500) this.waitFor = null
    }
    if (!ok.length) {
      if (ms - this.recent > 250) this.signal(context === 'blocked' ? '' : '请将手移入画面')
      return
    }
    if (this.prior.length && ok.length > 1)
      ok.sort(
        (a, b) =>
          length(a.points[0], this.prior[0], aspect) - length(b.points[0], this.prior[0], aspect),
      )
    const delta = ms - this.recent,
      dt = clamp(delta / 1000, 0.016, 0.18)
    this.recent = ms
    const fresh = !this.prior.length,
      alpha = 1 - Math.exp(-dt * (this.mobile ? 23 : 17))
    this.prior = ok[0].points.map((q, i) => {
      const old = this.prior[i] || q
      return {
        x: old.x + (q.x - old.x) * alpha,
        y: old.y + (q.y - old.y) * alpha,
        z: (old.z || 0) + ((q.z || 0) - (old.z || 0)) * alpha,
      }
    })
    const p = this.prior,
      current = classify(p, aspect, this.intent === 'pinch', this.mobile)
    const pose =
      ok.length > 1 && ok.slice(0, 2).every((h) => classify(h.points, aspect, false, this.mobile).pose === 'open')
        ? 'both'
        : current.pose
    const x = 1 - (p[0].x + p[9].x) * 0.5,
      y = (p[0].y + p[9].y) * 0.5
    this.velocity = 0.53 * this.velocity + 0.47 * (fresh ? 0 : (x - this.lastX) / dt)
    const moving = Math.abs(this.velocity) > 0.31
    if (moving) this.stillAt = ms
    this.lastX = x
    const pair = ok.length >= 2
    const heart = !!this.feedback.heart && pair && heartShape(ok[0].points, ok[1].points, aspect)
    if (context === 'blocked') this.signal('')
    if (this.waitFor) {
      if (context !== 'blocked') this.signal('请先松手')
      const same = this.waitFor === 'heart' ? heart : pose === this.waitFor
      if (same) this.released = -1
      else if (this.released < 0) this.released = ms
      if (this.released < 0 || ms - this.released < 165) return
      this.waitFor = null
      this.intent = 'idle'
    }
    if (context === 'blocked') {
      // Ignore selections made during flight, replay, or editing even
      // if the user still holds the pose as the view becomes interactive.
      if (heart || pose === 'open' || pose === 'pinch') {
        this.waitFor = heart ? 'heart' : pose === 'pinch' ? 'pinch' : 'open'
        this.released = -1
      }
      return
    }
    if (pair) this.turnDirection = 0
    if (heart) {
      this.signal('比心')
      if (this.heartSince < 0) this.heartSince = ms
      if (ms - this.heartSince > 440) {
        this.consume('heart')
        this.feedback.heart?.()
      }
      this.path.length = 0
      this.lastSpan = this.smoothSpan = 0
      this.intent = 'idle'
      return
    }
    this.heartSince = -1
    if (pair) {
      this.path.length = 0
      this.pairUntil = ms + 245
      this.signal('已识别双手')
      if (context === 'photo' || context === 'tree')
        this.scalePair(ok[0].points, ok[1].points, aspect, alpha)
      if (this.scaling || context !== 'tree' || pose !== 'both') {
        this.intent = 'idle'
        return
      }
    } else {
      this.smoothSpan = this.lastSpan = 0
      if (ms < this.pairUntil) return
      this.scaling = false
    }
    // A moving palm or a zoom owns the gesture through its release.
    // The palm that remains after lowering one hand cannot scatter or close.
    if (!pair) {
      if (pose === 'open') {
        this.relaxedAt = -1
        // Measure travel within the pose. Smoothed velocity may still
        // contain the previous hand position when the palm first opens.
        const raw = ok[0].points
        const palmX = (raw[0].x + raw[9].x) * 0.5
        if (this.intent !== 'open') {
          this.palmStartX = palmX
          this.turnX = this.turnAnchor = 1 - palmX
          this.returning = true
          this.travelSign = 0
        }
        const travel = palmX - this.palmStartX
        const sign = Math.sign(travel)
        // Ignore one outlying sample on a handheld phone. Two samples in
        // the same direction can confirm even a very short deliberate turn.
        if (this.mobile) {
          if (Math.abs(travel) > 0.044 || (Math.abs(travel) > 0.014 && this.travelSign === sign))
            this.palmClaimed = true
          this.travelSign = Math.abs(travel) > 0.01 ? sign : 0
        } else if (Math.abs(travel) > 0.019) this.palmClaimed = true
        this.turnX += (1 - palmX - this.turnX) * alpha
        if (context === 'tree' && this.palmClaimed) this.turn()
      } else if (pose === 'pinch') {
        this.relaxedAt = -1
      } else {
        if (this.relaxedAt < 0) this.relaxedAt = ms
        if (ms - this.relaxedAt >= 200) {
          this.palmClaimed = false
          this.turnDirection = 0
        }
      }
    }
    if (this.intent !== pose) {
      this.mark = ms
      if (pose === 'pinch') {
        this.pinchY = y
        this.pinchGap = current.gap
      }
      this.intent = pose
    }
    const held = ms - this.mark
    if (!pair) {
      const label = pose === 'open'
        ? this.turnDirection ? (this.returning ? '收指换向' : '旋转 · 收指换向')
          : this.palmClaimed ? '收指后可重新张掌' : context === 'tree' ? '张掌 · 散开' : '张掌 · 收起'
        : pose === 'fist' && context === 'tree' ? '握拳 · 聚拢'
        : pose === 'point' && context === 'tree' && held > 35 ? '食指指向'
        : pose === 'pinch' ? '捏合' : '已识别单手'
      this.signal(label)
    }
    if (held > 190 && pose !== this.locked) this.locked = 'idle'
    if (pose !== 'pinch' && held > 100) this.pinchChecked = false
    if (pose === 'pinch' && held > 46 && !this.pinchChecked) {
      this.pinchChecked = true
      if (context !== 'photo' && this.feedback.confirm?.()) {
        this.consume('pinch')
        return
      }
    }
    if (context !== 'tree') {
      if (context === 'photo' && pose !== 'pinch') this.photoSwipe(x, y, ms)
      else this.path.length = 0
      if (
        pose === 'open' && !this.palmClaimed && held > 525 &&
        ms - this.stillAt > 410 && ms >= this.swipeUntil + 400
      ) {
        this.consume('open')
        this.feedback.close?.()
      }
      return
    }
    if (pose === 'pinch' && held > 46) {
      // Anchor to the last applied motion, not the previous video frame.
      // Moving the palm takes precedence over noisy fingertip distances.
      const dy = this.pinchY - y
      // Wait for the landmark filter to settle after fingertip contact.
      // Vertical motion is available immediately.
      if (held < 175) this.pinchGap = current.gap
      const gap = current.gap - this.pinchGap
      if (Math.abs(dy) >= 0.0035) {
        this.palmClaimed = true
        const travel = clamp(dy, -0.045, 0.045)
        this.signal(travel > 0 ? '放大' : '缩小')
        this.feedback.zoom(Math.exp(travel * (this.mobile ? 5.9 : 4.2)))
        this.pinchY -= travel
        this.pinchGap = current.gap
      } else if (Math.abs(gap) > 0.085 && classify(ok[0].points, aspect, true, this.mobile).pose === 'pinch') {
        this.palmClaimed = true
        this.feedback.zoom(Math.exp(clamp(gap * 0.44, -0.1, 0.1)))
        this.pinchGap = current.gap
      }
    } else if (pose === 'point' && held > 35) {
      const gain = this.mobile ? 1.42 : 1.24
      this.feedback.stroke(clamp((1 - 2 * p[8].x) * gain, -1, 1), clamp((1 - 2 * p[8].y) * gain, -1, 1))
    } else if (
      (pose === 'both' || pose === 'open' || pose === 'fist') &&
      (pose !== 'open' || !this.palmClaimed) &&
      held > (pose === 'both' ? 260 : pose === 'open' ? 560 : 365) &&
      ms - this.stillAt > 240 &&
      this.locked !== pose &&
      ms >= this.allowed
    ) {
      this.feedback.trigger(pose)
      this.locked = pose
      this.allowed = ms + (pose === 'both' ? 1800 : 950)
      this.feedback.hint?.()
    }
  }
}
