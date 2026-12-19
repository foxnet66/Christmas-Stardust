import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Compatibility, canvasUnit } from '../src/scenes/compatibility'
import { place } from '../src/keepsakes/journey'

function project(w: number, h: number, y: number, z: number, tilt: number, zoom = 1, dolly = 1) {
  const state = { tilt, zoom, seq: { dolly } } as Compatibility
  return Compatibility.prototype.projectMount.call(state, w, h, y, z)
}

test('Canvas hanging objects follow the same perspective, tilt sign and origin as branches', () => {
  for (const tilt of [-0.195, 0, 0.38])
    for (const zoom of [0.75, 1, 2.24])
      for (const dolly of [0.946, 1, 1.18])
        for (const z of [0, 0.5, 1.5, 2.6]) {
          const p = project(390, 844, -2.21, z, tilt, zoom, dolly)
          const unit = (canvasUnit(390, 844, tilt, zoom, dolly) * 13) / (13 - z)
          const y = 0.49 * 844 + (2.21 + z * (tilt + 0.082)) * unit
          assert.ok(Math.abs(p.unit - unit) < 1e-8)
          assert.ok(Math.abs(p.screenY - y) < 1e-8)
        }
})

test('Canvas gift bounds fit default zoom at phone and tablet aspect ratios including full tilt', () => {
  const shapes = [[0.94, 0.94], [1, 0.72], [0.94, 0.69], [0.68, 1.08], [1, 0.65]]
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1366, 768]])
    for (const tilt of [-0.195, 0, 0.38])
      for (const [i, [width, height]] of shapes.entries())
        for (const hover of [0, 1])
          for (let degrees = 0; degrees < 85; degrees++) {
            const a = (degrees * Math.PI) / 180
            const p = place('gift', i, 0)
            const radius = 1.85 - p.y * 0.34 + hover * 0.14
            const { unit, screenY } = project(w, h, p.y - 0.012, radius * Math.cos(a), tilt)
            const half = (p.size * (1 + hover * 0.13)) / 2
            assert.ok(screenY + height * half * unit < h)
            assert.ok((radius * Math.sin(a) + 0.065 + width * half) * unit < w / 2)
          }
})
