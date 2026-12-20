import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync, strToU8 } from 'fflate'
import { pack, unpack, receive, makeLink } from '../src/send/links'
import { parse, attach, releaseSettings, assets } from '../src/studio/store'
import photos from '../public/photos/photos.json'
import gifts from '../public/gifts/gifts.json'
import basic from '../src/send/basic.json'
import other from '../src/send/other.json'
import { languages } from '../src/i18n'
import { type IncomingMessage, type ServerResponse } from 'node:http'
import handler from '../api/gifts'
import cleanup from '../api/cleanup'

const baseURI = 'https://test.invalid/noel/'
Object.assign(globalThis, { document: { baseURI }, location: new URL(baseURI) })
const draft = () =>
  parse({ name: 'Alicia', blessing: 'Joyeux Noël 🎄', photos, gifts, opened: [2, 3] }, new Map(), true)
const make = (s = draft(), cloud = false) => makeLink(s, cloud, new AbortController().signal)

test('all seven gift menus share their labels', () => {
  const menus = { ...basic, ...other }
  assert.deepEqual(Object.keys(menus).sort(), Object.keys(languages).sort())
  for (const menu of Object.values(menus))
    assert.deepEqual(Object.keys(menu).sort(), Object.keys(basic.en).sort())
})
test('link roundtrip keeps personal messages, photo crop and five gifts without read history', async () => {
  const s = draft()
  s.photos[0].x = 0.84
  s.gifts[0].title = 'For you'
  s.gifts[4].text = 'A very special letter'
  const url = new URL(await make(s))
  assert.equal(url.pathname, '/noel/')
  assert.ok(url.href.length <= 1250)
  assert.ok(!url.search.includes(s.name))
  assert.deepEqual(await receive(url.hash), { ...s, opened: [] })
  assert.deepEqual(s.opened, [2, 3])
})
test('damaged links, absent attachments and third-party media are rejected', async () => {
  const data = await pack(draft())
  data[data.length - 8] ^= 1
  assert.throws(() => unpack(data))
  await assert.rejects(receive('#gift=a.ab'))
  for (const src of [
    'https://elsewhere.invalid/test.jpg',
    'media/000000000000000000000000.jpg',
    'photos/../external/test.jpg',
  ]) {
    const bad = gzipSync(
      strToU8(JSON.stringify([1, '', '', [['p', src]], gifts.map((g) => [g.type]), '', {}])),
    )
    assert.throws(() => unpack(bad))
  }
})
test('audio travels as bytes only, with no sender filename or browser URL', async () => {
  const s = draft()
  s.music = attach(new Blob(['sound'], { type: 'audio/mpeg' }), 'sensitive.mp3')
  const t = unpack(await pack(s))
  assert.notEqual(t.music, s.music)
  assert.notEqual(assets.get(t.music)?.name, 'sensitive.mp3')
  assert.equal(await assets.get(t.music)?.blob.text(), 'sound')
  releaseSettings(t)
  releaseSettings(s)
})
test('no automatic upload of large media', async () => {
  const s = draft()
  s.music = attach(new Blob([new Uint8Array(47000)], { type: 'audio/mpeg' }), 'song.mp3')
  await assert.rejects(make(s), /size/)
  releaseSettings(s)
})
test('optional short link round trip uses a mock endpoint with opaque content', async (t) => {
  const s = draft()
  const id = 'c'.repeat(32)
  let body: Uint8Array<ArrayBuffer> = new Uint8Array()
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'POST') {
      assert.equal(url, '/api/gifts')
      body = new Uint8Array(init.body as ArrayBuffer)
      return Response.json({ id })
    }
    assert.equal(url, '/api/gifts?id=' + id)
    return new Response(body)
  })
  const url = new URL(await make(s, true))
  assert.ok(body.length > 36)
  assert.ok(!Buffer.from(body).includes(s.name))
  assert.deepEqual(await receive(url.hash), { ...s, opened: [] })
  body[0] ^= 1
  await assert.rejects(receive(url.hash))
})
test('server rejects disabled sharing, invalid origins, oversized submissions and unauthenticated cleanup', async () => {
  let status = 0
  const res = {
    setHeader() {},
    writeHead(code: number) {
      status = code
    },
    end() {},
  } as unknown as ServerResponse
  const req = {
    method: 'POST',
    url: '/api/gifts',
    headers: {
      host: 'test.invalid',
      'content-type': 'application/octet-stream',
      'content-length': '3900000',
    },
  } as unknown as IncomingMessage
  delete process.env.STARDUST_SHARE_ENABLED
  await handler(req, res)
  assert.equal(status, 503)
  process.env.STARDUST_SHARE_ENABLED = '1'
  process.env.BLOB_READ_WRITE_TOKEN = 'test'
  await handler(req, res)
  assert.equal(status, 403)
  req.headers.origin = 'https://test.invalid'
  await handler(req, res)
  assert.equal(status, 413)
  req.method = 'GET'
  await cleanup(req, res)
  assert.equal(status, 403)
})
