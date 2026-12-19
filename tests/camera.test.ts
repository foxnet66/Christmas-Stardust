import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HandInput } from '../src/gestures/camera'

test('camera starts off and stops a delayed stream if disabled during permission prompt', async (t) => {
  const stub = (name: string, value: unknown) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  let prompts = 0, stopped = 0
  let reply!: (stream: unknown) => void
  stub('document', { createElement: () => ({ pause() {} }) })
  stub('window', { isSecureContext: true })
  stub('navigator', {
    mediaDevices: {
      getUserMedia: (opts: MediaStreamConstraints) => {
        assert.equal(opts.audio, false)
        prompts++
        return new Promise(resolve => { reply = resolve })
      },
    },
  })
  const camera = new HandInput({ trigger() {}, rotate() {}, stroke() {}, zoom() {} }, () => {})
  assert.equal(prompts, 0)
  const opening = camera.toggle()
  assert.equal(prompts, 1)
  assert.equal(camera.state, 'loading')
  await camera.toggle()
  reply({ getTracks: () => [{ stop() { stopped++ } }] })
  await opening
  assert.equal(stopped, 1)
  assert.equal(camera.state, 'off')
})

test('phone video clock works without render ticks, ignores ambiguous handedness and releases resources', async t => {
  const stub = (key: string, value: unknown) => {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (prev) Object.defineProperty(globalThis, key, prev)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const { readFileSync } = await import('node:fs')
  const fist = JSON.parse(readFileSync(new URL('./fixtures/landmarks.json', import.meta.url), 'utf8'))[0].pose[0]
  fist.confidence = .51 // weak left/right classification despite valid landmarks
  let frames = 0, stopped = false, removed = false, terminated = false, cancelled = false
  let callback!: (now: number) => void
  const video = {
    videoWidth: 480, videoHeight: 640, currentTime: 0, readyState: 3, style: {},
    setAttribute() {}, pause() {}, play() {}, remove() { removed = true },
    requestVideoFrameCallback(fn: typeof callback) { callback = fn; return 42 },
    cancelVideoFrameCallback(id: number) { cancelled = id === 42 }
  }
  class WorkerStub {
    onmessage!: (data: unknown) => void
    terminate() { terminated = true }
    postMessage(data: { base?: string, time?: number, aspect?: number }) {
      if(data.base) return this.onmessage({ data: { ready: true } })
      frames++
      this.onmessage({ data: { hands: [fist], time: data.time, aspect: data.aspect } })
    }
  }
  stub('document', { baseURI: 'https://example.test/', body: { append() {} }, createElement: () => video })
  stub('window', { isSecureContext: true, setTimeout, innerWidth: 390, innerHeight: 844, OffscreenCanvas: {}, createImageBitmap: {} })
  stub('navigator', { mediaDevices: { getUserMedia: async () => ({
    getVideoTracks: () => [], getTracks: () => [{stop(){ stopped = true }}]
  }) } })
  stub('Worker', WorkerStub)
  stub('createImageBitmap', async () => ({close() {}}))
  const events: string[] = []
  const control = new HandInput({ trigger(e) {events.push(e)}, rotate() {}, stroke() {}, zoom() {} }, () => {}, true)
  await control.toggle()
  assert.equal(control.state,'on')
  for(let i=1; i<=24; i++) {
    video.currentTime = i/24
    callback(i*1000/24)
    await Promise.resolve()
  }
  assert.equal(frames,24)
  assert.deepEqual(events,['fist'])
  control.sample(1050)
  assert.equal(frames,24)
  video.currentTime = 1.2
  control.sample(1200) // stopped video callback falls back to render sampling
  await Promise.resolve()
  assert.equal(frames,25)
  control.stop()
  callback(1400)
  assert.ok(cancelled && stopped && terminated && removed)
  assert.equal(frames,25)
})

test('desktop mirror reuses the inference stream and releases it when closed', async t => {
  const stub = (key: string, value: unknown) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable:true, value })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  let opens = 0, ended = 0, paused = false
  const stream = { getVideoTracks:()=>[], getTracks:()=>[{ stop() { ended++ } }] }
  const video = { srcObject:null, play() {}, pause() { paused=true } } as unknown as HTMLVideoElement
  stub('document', { baseURI:'https://example.test/' })
  stub('window', { isSecureContext:true, setTimeout, OffscreenCanvas:{}, createImageBitmap:{} })
  stub('navigator', { mediaDevices:{ getUserMedia:async()=>{ opens++; return stream } } })
  stub('Worker', class {
    onmessage!: (event: unknown)=>void
    postMessage() { this.onmessage({ data:{ ready:true } }) }
    terminate() {}
  })
  const camera = new HandInput({trigger(){},rotate(){},stroke(){},zoom(){}},()=>{},false,video)
  assert.equal(opens,0)
  await camera.toggle()
  assert.equal(camera.state,'on')
  assert.equal(opens,1)
  assert.equal(video.srcObject,stream)
  assert.ok(video.muted && video.playsInline)
  await camera.toggle()
  assert.ok(paused)
  assert.equal(ended,1)
  assert.equal(video.srcObject,null)
})
