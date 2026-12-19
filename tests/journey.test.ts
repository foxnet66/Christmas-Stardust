import assert from 'node:assert/strict'
import test from 'node:test'
import { Journey, FILM, keyOf, same, slots, place } from '../src/keepsakes/journey'
import { photoCrop } from '../src/keepsakes/crop'
import { rng } from '../src/utils/math'

const gift = (index = 0) => ({ kind: 'gift', index }) as const
const photo = (index = 0) => ({ kind: 'photo', index }) as const
function atTree(j: Journey) {
  assert.equal(j.phase, 'tree')
  assert.equal(j.context, 'tree')
  assert.equal(j.blocked, false)
  assert.equal(j.selected, undefined)
  assert.equal(j.previous, undefined)
  assert.equal(j.progress, 0)
  assert.equal(j.opening, 0)
  assert.equal(j.pending, false)
}

test('first tap isolates a gift, repeated taps in transit cannot open or replace it', () => {
  const j = new Journey()
  atTree(j)
  assert.ok(j.select(gift(2)))
  for (let i = 0; i < 96; i++) {
    j.step(1 / 120)
    assert.equal(j.select(photo()), false)
    assert.equal(j.unwrap(), false)
    assert.equal(j.turn(1, 5), false)
    assert.equal(j.start(), false)
    assert.equal(j.context, 'blocked')
  }
  assert.ok(same(j.selected, gift(2)))
  assert.ok(j.focus > 0 && j.focus < 1)
  j.step(0.12)
  assert.equal(j.focus, 1)
  assert.equal(j.context, 'gift')
  assert.equal(j.opening, 0)
  assert.ok(j.unwrap())
  for (let i = 0; i < 156; i++) {
    assert.equal(j.unwrap(), false)
    assert.equal(j.start(), false)
    j.step(1 / 60)
  }
  assert.equal(j.context, 'blocked')
  j.step(0.06)
  assert.equal(j.phase, 'read')
  assert.equal(j.context, 'gift')
  assert.equal(j.opening, 1)
  assert.equal(j.unwrap(), false)
})

test('close during flight or halfway through a lid animation reverses at its current position', () => {
  const j = new Journey()
  for (const item of [photo(1), gift(1)]) {
    j.select(item)
    j.step(0.41)
    const at = j.focus
    j.close()
    j.close()
    assert.equal(j.focus, at)
    assert.equal(j.context, 'blocked')
    j.step(0.1)
    assert.ok(j.focus > 0 && j.focus < at)
    j.step(0.8)
    atTree(j)
  }
  for (const time of [0, 0.01, 0.7, 1.6, 2.64, 2.66]) {
    assert.ok(j.select(gift(1)))
    j.step(1)
    assert.ok(j.unwrap())
    j.step(time)
    const lid = j.opening
    j.close()
    assert.equal(j.opening, lid)
    assert.equal(j.focus, 1)
    if (lid > 0) {
      j.step(lid * 0.665)
      assert.ok(Math.abs(j.opening - lid * 0.5) < 1e-6)
      assert.equal(j.focus, 1)
      assert.equal(j.unwrap(), false)
      j.step(1.4)
    }
    j.step(0.77)
    atTree(j)
  }
})

test('all five gifts can be opened repeatedly, and a card closes before its box flies home', () => {
  const j = new Journey()
  for (let round = 0; round < 3; round++)
    for (let i = 0; i < 5; i++) {
      assert.ok(j.select(gift(i)))
      j.step(0.9)
      assert.ok(j.unwrap())
      j.step(2.7)
      assert.equal(j.phase, 'read')
      assert.equal(j.turn(-1, 7), false)
      j.close()
      j.step(0.5)
      assert.ok(j.opening > 0 && j.opening < 1)
      assert.equal(j.progress, 1)
      j.step(0.85)
      assert.equal(j.phase, 'home')
      assert.equal(j.opening, 0)
      assert.equal(j.select(gift((i + 1) % 5)), false)
      j.step(0.8)
      atTree(j)
    }
})

test('album wraps both ways and defers a close until the active swipe lands', () => {
  const j = new Journey()
  j.select(photo())
  j.step(1)
  assert.equal(j.context, 'photo')
  assert.equal(j.unwrap(), false)
  assert.equal(j.turn(1, 1), false)
  assert.equal(j.turn(1, 0), false)
  assert.ok(j.turn(-1, 9))
  assert.equal(j.direction, -1)
  assert.ok(same(j.previous, photo(0)) && same(j.selected, photo(8)))
  j.step(0.27)
  assert.equal(j.slide, 0.5)
  assert.equal(j.turn(1, 9), false)
  j.step(0.28)
  assert.equal(j.context, 'photo')
  assert.equal(j.previous, undefined)
  assert.ok(j.turn(1, 9))
  assert.equal(j.direction, 1)
  assert.ok(same(j.selected, photo(0)))
  j.step(0.18)
  for (let i = 0; i < 25; i++) {
    j.close()
    assert.equal(j.unwrap(), false)
    assert.equal(j.turn(-1, 9), false)
    assert.equal(j.select(gift()), false)
  }
  assert.equal(j.pending, true)
  assert.equal(j.context, 'blocked')
  j.step(0.36 + 1e-8)
  assert.equal(j.phase, 'home')
  assert.equal(j.pending, false)
  assert.equal(j.previous, undefined)
  j.step(0.8)
  atTree(j)
})

test('finale timer clamps, cannot restart while live, and supports skip and fresh replay', () => {
  const j = new Journey()
  assert.ok(FILM >= 12 && FILM <= 15)
  for (const dt of [0, 1.4, 6.1, 10.5, FILM, FILM + 20]) {
    assert.ok(j.start())
    assert.equal(j.cinema, 0)
    j.step(dt)
    j.close()
    assert.equal(j.context, 'blocked')
    assert.equal(j.start(), false)
    assert.equal(j.unwrap(), false)
    assert.equal(j.select(photo()), false)
    assert.equal(j.cinema, Math.min(FILM, dt))
    j.stop()
    j.stop()
    atTree(j)
    assert.equal(j.cinema, 0)
  }
  j.phase = 'editor'
  assert.equal(j.start(), false)
  assert.equal(j.select(gift()), false)
  assert.equal(j.context, 'blocked')
})

test('rotating six slots never repeat in a batch and can visit every memory', () => {
  assert.deepEqual(slots(0, 0), [])
  assert.deepEqual(slots(1, 7), [0])
  assert.deepEqual(slots(8, 6), [6, 7, 0, 1, 2, 3])
  assert.equal(same(undefined, undefined), false)
  assert.equal(same(photo(1), gift(1)), false)
  assert.notEqual(keyOf(photo(3)), keyOf(gift(3)))
  for (let count = 1; count <= 120; count++) {
    const visited = new Set<number>()
    for (let start = 0; start < count; start += 6) {
      const page = slots(count, start)
      assert.equal(page.length, Math.min(6, count))
      assert.equal(new Set(page).size, page.length)
      for (const index of page) {
        assert.ok(index >= 0 && index < count)
        visited.add(index)
      }
    }
    assert.equal(visited.size, count)
    const sites = slots(count, 0).map((_, i) => place('photo', i, count))
    assert.equal(new Set(sites.map((s) => s.az)).size, sites.length)
    for (const site of sites) {
      assert.ok(Number.isFinite(site.az) && site.size > 0)
      assert.ok(site.y + site.size * 0.83 < 2.42)
    }
  }
  for (let i = 0; i < 5; i++) {
    const site = place('gift', i, 5)
    assert.ok(Number.isFinite(site.az) && site.y < 0 && site.y > -3 && site.size > 0)
  }
})

test('10,000 mixed commands preserve phase invariants under irregular frame timing', () => {
  const j = new Journey(),
    r = rng(20627)
  const requests = [
    () => j.select(photo(Math.floor(r() * 8))),
    () => j.select(gift(Math.floor(r() * 5))),
    () => j.unwrap(),
    () => j.close(),
    () => j.start(),
    () => j.stop(),
    () => j.turn(1, 8),
    () => j.turn(-1, 8),
  ]
  for (let i = 0; i < 10000; i++) {
    requests[Math.floor(r() * requests.length)]()
    j.step(r() ** 3 * 0.5)
    for (const n of [j.focus, j.progress, j.slide, j.opening]) assert.ok(n >= 0 && n <= 1)
    assert.ok(j.cinema >= 0 && j.cinema <= FILM)
    if (j.phase === 'tree') atTree(j)
    if (j.opening > 0) assert.ok(j.selected?.kind === 'gift' && j.focus === 1)
    if (j.previous || j.pending) assert.ok(j.phase === 'album' && j.selected?.kind === 'photo')
    if (j.phase === 'film') assert.equal(j.selected, undefined)
    else if (j.blocked) assert.ok(j.selected)
  }
  j.stop()
  j.close()
  for (let i = 0; i < 4; i++) j.step(1)
  atTree(j)
})

test('26,460 rectangular crops preserve ratio, focal point and image bounds', () => {
  for (let style = 0; style < 5; style++)
    for (const aspect of [0.12, 0.25, 0.5, 0.66, 0.75, 1, 1.333, 1.6, 1.84, 2.2, 4, 8])
      for (let x = 0; x <= 20; x++)
        for (let y = 0; y <= 20; y++) {
          const { ratio, left, top, width, height } = photoCrop(aspect, x / 20, y / 20, style)
          assert.ok(width > 0 && height > 0 && Math.abs((aspect * width) / height - ratio) < 1e-6)
          assert.ok(left >= 0 && top >= 0 && left + width <= 1.000001 && top + height <= 1.000001)
          assert.ok(left <= x / 20 && top <= y / 20 && left + width >= x / 20 && top + height >= y / 20)
        }
})

import { planRemoval, withoutImports } from '../src/studio/localPhotos'
import type { Settings } from '../src/studio/store'

test('local photo cleanup preserves bundled photos, ZIP sample copies, music and gifts', async () => {
  const photo = (id: string, src: string) => ({ id, src, title: id, text: id, date: '', place: '', x: .5, y: .5, style: 0 })
  const data: Settings = {
    name: 'A', blessing: 'B', music: 'media/theme.mp3', opened: [1, 3],
    photos: [photo('lake', 'photos/lake.jpg'), photo('snow', 'media/snow.jpg'), photo('personal', 'media/mine.jpg')],
    gifts: [{ title: 'gift', type: 'audio', src: 'media/gift.mp3', text: '' }],
  }
  const blobs = new Map(['media/snow.jpg', 'media/mine.jpg', data.music, data.gifts[0].src].map(key =>
    [key, { key, name: key, blob: new Blob([key]) }]))
  const saved = { data, blobs }
  const plan = await planRemoval(saved, async () => [{ id: 'snow', src: 'snow.jpg' }], async b => await b.text() === 'media/snow.jpg')
  assert.equal(plan.count, 1)
  data.blessing = 'newer'
  const after = withoutImports(saved, plan)
  assert.deepEqual(after.data, { ...data, photos: data.photos.slice(0, 2) })
  assert.deepEqual([...after.blobs.keys()], ['media/snow.jpg', data.music, data.gifts[0].src])
  assert.equal(saved.blobs.size, 4)
  data.photos.push(photo('new', 'media/new.jpg'))
  assert.throws(() => withoutImports(saved, plan))
  assert.equal((await planRemoval()).count, 0)
})
