import { test } from 'node:test'
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici'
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
  delete process.env.BLOB_READ_WRITE_TOKEN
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

import { giftPage } from '../src/send/address'
import { archive, unpack as readGift } from '../src/studio/archive'

test('legacy fragments survive known share suffixes, encoding and soft line wraps', async () => {
  const source = draft()
  const link = await make(source)
  const hash = new URL(link).hash
  for (const v of [
    hash + '?from=timeline&isappinstalled=0',
    hash + '&utm_source=chat',
    hash + '%E3%80%82',
    hash + '.',
    hash + '#wechat_redirect',
    hash.replace('=', '%3D'),
    link.slice(0, 80) + '\n' + link.slice(80),
  ]) {
    assert.deepEqual(await receive(v), { ...source, opened: [] })
  }
  assert.ok(giftPage(new URL(link.split('#')[0])))
  assert.ok(giftPage(new URL(baseURI + '?gift=file')))
  assert.ok(!giftPage(new URL(baseURI)))
  await assert.rejects(receive(hash.slice(0, 120)), { reason: 'invalid' })
  await assert.rejects(receive(''), { reason: 'invalid' })
})
test('only confirmed expiry displays expired, not a timeout, missing blob or server outage', async (t) => {
  const link = '#gift=b.' + 'a'.repeat(32) + '.' + 'A'.repeat(16) + '.' + 'A'.repeat(43)
  let status = 410
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status }))
  await assert.rejects(receive(link), { reason: 'expired' })
  status = 404
  await assert.rejects(receive(link), { reason: 'missing' })
  status = 503
  await assert.rejects(receive(link), { reason: 'network' })
})
test('a music and video gift larger than the inline limit travels by ZIP without access to sender storage', async () => {
  const s = draft()
  const movie = new Uint8Array(1100000)
  movie[1048600] = 51
  s.music = attach(new Blob(['audio'], { type: 'audio/mpeg' }), 'original.mp3')
  s.gifts[0] = {
    type: 'video',
    title: 'For you',
    text: 'Play',
    src: attach(new Blob([movie], { type: 'video/mp4' }), 'original.mp4'),
  }
  const zip = await archive(s, true)
  releaseSettings(s)
  const opened = await readGift(new File([zip], 'Christmas-Gift.zip'))
  assert.deepEqual(opened.opened, [])
  assert.equal(opened.name, s.name)
  assert.equal(await assets.get(opened.music)?.blob.text(), 'audio')
  assert.deepEqual(new Uint8Array(await assets.get(opened.gifts[0].src)!.blob.arrayBuffer()), movie)
  assert.equal(opened.photos[0].src, s.photos[0].src)
  releaseSettings(opened)
})

test('only the official production site enables connected storage by default and accepts an explicit opt-out', async () => {
  const req = { method: 'GET', url: '/api/gifts', headers: {} } as IncomingMessage
  let value: unknown
  const res = {
    setHeader() {},
    writeHead() {},
    end(body: string) {
      value = JSON.parse(body).enabled
    },
  } as unknown as ServerResponse
  const check = async (expected: boolean) => {
    value = undefined
    await handler(req, res)
    assert.equal(value, expected)
  }
  delete process.env.STARDUST_SHARE_ENABLED
  delete process.env.BLOB_READ_WRITE_TOKEN
  process.env.VERCEL_ENV = 'production'
  process.env.VERCEL_PROJECT_PRODUCTION_URL = 'noelglow.vercel.app'
  await check(false)
  process.env.BLOB_READ_WRITE_TOKEN = 'test'
  await check(true)
  process.env.VERCEL_ENV = 'preview'
  await check(false)
  process.env.VERCEL_ENV = 'production'
  process.env.VERCEL_PROJECT_PRODUCTION_URL = 'example.invalid'
  await check(false)
  process.env.STARDUST_SHARE_ENABLED = '1'
  await check(true)
  process.env.VERCEL_PROJECT_PRODUCTION_URL = 'noelglow.vercel.app'
  process.env.STARDUST_SHARE_ENABLED = '0'
  await check(false)
})

import { withoutUploads } from '../src/send/links'
test('optional media-free link keeps the message and never changes the original', async () => {
  const s = draft()
  s.music = attach(new Blob(['song'], { type: 'audio/mpeg' }), 'music.mp3')
  s.photos[1].src = attach(new Blob(['photo'], { type: 'image/jpeg' }), 'private.jpg')
  s.gifts[0] = {
    type: 'video',
    title: 'Birthday',
    text: 'My message',
    src: attach(new Blob(['movie'], { type: 'video/mp4' }), 'movie.mp4'),
  }
  const url = await make(withoutUploads(s))
  const out = await receive(new URL(url).hash)
  assert.equal(out.name, s.name)
  assert.equal(out.photos.length, s.photos.length - 1)
  assert.equal(out.music, '')
  assert.deepEqual(out.gifts[0], { type: 'letter', title: 'Birthday', text: 'My message', src: '' })
  assert.equal(s.gifts[0].type, 'video')
  assert.ok(assets.has(s.music))
  releaseSettings(s)
})

test('standalone gift embeds shipped assets and personal audio, even offline', async (t) => {
  const s = draft()
  s.photos = s.photos.slice(0, 1)
  s.music = attach(new Blob(['our song'], { type: 'audio/mpeg' }), 'sender.mp3')
  const image = new Uint8Array([255, 216, 255, 217])
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(image))
  const zip = await archive(s, 'standalone')
  assert.equal(fetch.mock.callCount(), 1)
  releaseSettings(s)
  const gift = await readGift(new File([zip], 'gift.zip'))
  assert.equal(fetch.mock.callCount(), 1)
  assert.deepEqual(gift.opened, [])
  assert.deepEqual(new Uint8Array(await assets.get(gift.photos[0].src)!.blob.arrayBuffer()), image)
  assert.equal(await assets.get(gift.music)?.blob.text(), 'our song')
  assert.notEqual(assets.get(gift.music)?.name, 'sender.mp3')
  releaseSettings(gift)
})

test('private store responses without a Content-Length still deliver the complete gift', async (t) => {
  const env = process.env
  process.env = { ...env, STARDUST_SHARE_ENABLED: '1', BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_mock_test' }
  delete process.env.BLOB_STORE_ID
  delete process.env.VERCEL_OIDC_TOKEN
  const dispatcher = getGlobalDispatcher()
  const mock = new MockAgent()
  mock.disableNetConnect()
  setGlobalDispatcher(mock)
  t.after(async () => {
    process.env = env
    setGlobalDispatcher(dispatcher)
    await mock.close()
  })
  const req = { method: 'GET', url: '/api/gifts?id=' + 'a'.repeat(32) } as IncomingMessage
  const data = Buffer.alloc(512, 42)
  let status = 0
  let length: number | undefined
  let body: unknown
  const res = {
    setHeader() {},
    writeHead(code: number, headers: Record<string, number>) {
      status = code
      length = headers['Content-Length']
    },
    end(bytes: unknown) {
      body = bytes
    },
  } as unknown as ServerResponse
  const store = mock.get(/^https:\/\/mock\.private\.blob\.vercel-storage\.com$/)
  const path = '/noel-v1/' + 'a'.repeat(32) + '?cache=0'
  store.intercept({ path }).reply(200, data)
  store.intercept({ path }).reply(200, Buffer.alloc(0))
  await handler(req, res)
  assert.equal(status, 200)
  assert.equal(length, data.byteLength)
  assert.deepEqual(body, data)
  await handler(req, res)
  assert.equal(status, 503)
})
