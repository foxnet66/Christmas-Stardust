import * as T from 'three'
import type { Shared } from '../core/uniforms'
import { lightCloud } from '../particles/lights'
import { rng } from '../utils/math'
import vs from '../shaders/trails.vert.glsl?raw'
export class Trails {
  history = Array.from({ length: 32 }, () => new T.Vector3(4, 4, -3))
  points: T.Points
  constructor(private u: Shared) {
    const p = [],
      data = [],
      r = rng(89666)
    for (const [kind, n] of [2800, 550, 550, 550, 1200].entries()) {
      for (let j = 0; j < n; j++) {
        p.push(j / n, 0, 0)
        data.push(kind, r(), r(), r())
      }
    }
    this.points = lightCloud(
      u,
      vs,
      { position: new Float32Array(p), data: new Float32Array(data) },
      undefined,
      { history: { value: this.history } },
    )
    this.points.renderOrder = 4
  }
  move(x: number, y: number) {
    const a = this.history,
      t = this.u.uTime.value
    if (t - a[0].z > 0.21) for (const q of a) q.set(x, y, t)
    if (t - a[0].z > 0.006) for (let j = 31; j > 0; j--) a[j].copy(a[j - 1])
    a[0].set(x, y, t)
    this.u.uPointer.value.set(x, y, 1)
  }
  reset() {
    for (const p of this.history) p.z = -30
  }
}
