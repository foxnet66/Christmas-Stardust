import { giftPage, giftBody } from './send/address'
import { say } from './send/copy'
import { locale, onLanguage } from './i18n'
import { tr, restoreLanguage } from './i18n'
import { Experience } from './keepsakes/experience'
import { Controls } from './ui/controls'
import { Sound } from './audio/score'
import { HandInput } from './gestures/camera'
import { bindInput } from './interactions/input'
import { Quality } from './core/quality'
import { extensions } from './core/extensions'
import type { Player } from './core/player'
import { clamp } from './utils/math'

const offline = import.meta.env.OFFLINE_GIFT
if (offline) restoreLanguage(document.documentElement.lang)
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
async function start() {
  const sound = new Sound()
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const mobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 570
  const quality = new Quality(mobile, !!navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
  const player: Player = gl
    ? new (await import('./scenes/world')).World(canvas, sound.cue)
    : new (await import('./scenes/compatibility')).Compatibility(canvas, sound.cue)
  const state = player.seq
  let active = true,
    lost = false,
    disposed = false,
    raf = 0,
    prev = 0
  const set = (gather: boolean) => {
    state.set(gather)
    ui.morph(gather)
    player.idle = 0
  }
  const ui = new Controls(async (action) => {
    player.idle = 0
    if (ex.busy && action !== 'screen' && action !== 'music' && action !== 'hands') return
    if (action === 'send') ex.send()
    if (action === 'settings') ex.edit()
    if (action === 'toggle') set(!state.target)
    if (action === 'gather' || action === 'scatter') set(action === 'gather')
    if (action === 'music') {
      try {
        ui.music(await sound.toggle())
      } catch {
        ui.toast(tr('当前浏览器无法开启声音'))
      }
    }
    if (action === 'replay') {
      player.replay()
      ui.morph(true)
    }
    if (action === 'screen') void ui.fullscreen()
    if (action === 'hands' && !offline) void hands.toggle()
  })
  let tracking = ''
  const hands = new HandInput(
    {
      tracking: (label) => {
        tracking = label
      },
      landmarks: (found, _aspect, origin) => ui.preview.draw(found, origin),
      context: () => ex.context,
      confirm: () => ex.confirm(),
      targeting: () => !!ex.handTarget,
      holdTarget: () => ex.holdTarget(),
      locate: (x, y) => {
        if (!ex.handTarget)
          ui.aim(((1 + x) * canvas.clientWidth) / 2, ((1 - y) * canvas.clientHeight) / 2, false)
      },
      clearAim: () => {
        ex.releaseHand()
        ui.clearAim()
      },
      swipe: (dir) => ex.turn(dir),
      close: () => ex.close(),
      heart: () => ex.heart(),
      trigger: (pose) => {
        if (ex.busy) return
        if (pose === 'both') state.burst()
        else if (state.intro || (pose === 'fist') !== state.target) set(pose === 'fist')
        for (const e of extensions) e.gesture?.(pose, 1)
      },
      holdRotation: () => {
        if (!ex.busy && !player.held) player.idle = 0
      },
      rotate: (delta) => {
        if (ex.busy || player.held) return
        player.idle = 0
        player.yaw += delta
        player.speed = 0 // World already damps the angle toward the committed yaw.
      },
      stroke: (x, y) => {
        player.idle = 0
        if (ex.busy) return
        const px = ((1 + x) * canvas.clientWidth) / 2
        const py = ((1 - y) * canvas.clientHeight) / 2
        ex.point(px, py, true)
        ui.aim(px, py)
        player.trails.move(x, y)
      },
      zoom: (factor) => {
        player.idle = 0
        if (ex.busy) {
          ex.zoom(factor)
          return
        }
        player.wantedZoom = clamp(player.wantedZoom * factor, 0.75, 2.24)
      },
      hint: () => sound.cue('hand'),
    },
    (mode, message) => {
      ui.hands(mode, message)
      if (mode !== 'on') ex.releaseHand()
      ex.giftPrompt()
      if (mobile && !disposed) resize()
    },
    mobile,
    ui.preview.video,
  )
  let release: (() => void) | undefined
  const ex = new Experience(canvas, player, ui, sound, () => {
    release?.()
    release = undefined
  })
  if (!offline) ex.sender = async (s, done) => (await import('./send/web')).send(s, done)
  if (offline) {
    ex.receiving = true
    const { readPage } = await import('./send/readPage')
    const received = await readPage()
    await ex.load(received)
    ui.toast((received.name ? received.name + ' · ' : '') + say('open'))
  } else if (giftPage(location)) {
    ex.receiving = true
    const back = document.createElement('a')
    back.id = 'make-tree'
    back.href = location.pathname + '?lang=' + locale
    back.textContent = say('home')
    document.body.append(back)
    onLanguage(() => {
      back.textContent = say('home')
      back.href = location.pathname + '?lang=' + locale
    }, new AbortController().signal)
    const showGift = async (received: import('./studio/store').Settings) => {
      await ex.load(received)
      ui.toast((received.name ? received.name + ' · ' : '') + say('open'))
    }
    const problem = (reason: 'network' | 'expired' | 'invalid' | 'missing' | 'unsupported' | 'choose') => {
      const warning = document.createElement('section')
      warning.id = 'gift-error'
      warning.setAttribute('role', 'alert')
      const message = document.createElement('p')
      message.textContent = say(reason)
      warning.append(message)
      if (reason === 'invalid') {
        const input = document.createElement('textarea')
        input.placeholder = say('paste')
        input.setAttribute('aria-label', say('paste'))
        input.spellcheck = false
        input.autocomplete = 'off'
        input.autocapitalize = 'off'
        input.addEventListener('keydown', (e) => e.stopPropagation())
        const open = document.createElement('button')
        open.textContent = say('openLink')
        open.onclick = () => {
          try {
            const token = giftBody(input.value)
            const target = '#gift=' + token
            if (location.hash === target) location.reload()
            else location.replace(target)
          } catch {
            input.select()
            message.textContent = say('invalid')
          }
        }
        warning.append(input, open)
      } else if (reason === 'network') {
        const retry = document.createElement('button')
        retry.textContent = say('retry')
        retry.onclick = () => location.reload()
        warning.append(retry)
      }
      if (reason === 'choose' || reason === 'invalid') {
        const picker = document.createElement('input')
        picker.type = 'file'
        picker.accept = '.zip,application/zip'
        picker.hidden = true
        const choose = document.createElement('button')
        choose.textContent = say('chooseFile')
        choose.onclick = () => picker.click()
        picker.onchange = async () => {
          const file = picker.files?.[0]
          if (!file || choose.disabled) return
          picker.value = ''
          choose.disabled = true
          message.textContent = say('making')
          try {
            const { unpack } = await import('./studio/archive')
            const gift = await unpack(file)
            await showGift(gift)
            warning.remove()
          } catch {
            choose.disabled = false
            message.textContent = say('badFile')
          }
        }
        warning.append(picker, choose)
      }
      document.body.append(warning)
    }
    if (new URLSearchParams(location.search).get('gift') === 'file' && !location.hash.startsWith('#gift='))
      problem('choose')
    else {
      try {
        const { receive, GiftProblem } = await import('./send/links')
        const received = await receive(location.hash).catch((e) => {
          problem(e instanceof GiftProblem ? e.reason : 'network')
          return null
        })
        if (received) await showGift(received)
      } catch {
        problem('network')
      }
    }
  } else
    void ex.load().catch((e) => {
      console.error(e)
      ui.toast(tr('相册载入失败，仍可欣赏星尘'))
    })
  function inputs() {
    if (!ex.busy && !release)
      release = bindInput(
        canvas,
        player,
        () => set(!state.target),
        (x, y) => ex.tap(x, y),
        (x, y) => ex.point(x, y),
      )
  }
  inputs()
  const events = new AbortController(),
    signal = events.signal
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    // Reserve headroom for the video pipeline while the camera is active.
    const tier = mobile && hands.state !== 'off' ? Math.min(1, quality.tier) : quality.tier
    if (w > 1 && h > 1 && !lost) player.size(w, h, devicePixelRatio || 1, tier, mobile)
  }
  function frame(time: number) {
    if (!active || lost || disposed) return
    const interval = prev ? (time - prev) / 1000 : 0
    prev = time
    if (quality.sample(interval)) resize()
    const dt = Math.min(Math.max(interval, 0), 0.45)
    if (document.getElementById('send-panel')) {
      raf = requestAnimationFrame(frame)
      return
    }
    hands.sample(time)
    if (hands.state === 'on') {
      const context = ex.context
      const target = ex.handTarget
      ui.preview.guide.context(context, target?.kind === 'gift')
      if (context === 'tree') ui.showAim(target)
      else ui.clearAim()
      if (ex.j.phase === 'inspect' && ex.j.selected?.kind === 'gift') ex.giftPrompt(tracking === '请松开两指')
      ui.tracking(
        context === 'blocked'
          ? '手势暂停'
          : target
            ? target.kind === 'gift'
              ? '礼盒已瞄准'
              : '照片已瞄准'
            : tracking === '已识别单手' && context === 'tree'
              ? '请只伸食指'
              : tracking || '请将手移入画面',
      )
    }
    ex.before(dt)
    player.frame(dt)
    ex.after(dt)
    inputs()
    sound.tick()
    for (const e of extensions) e.update?.(state.stage, state.clock, player.u.uJoin.value)
    raf = requestAnimationFrame(frame)
  }
  function pause() {
    active = false
    cancelAnimationFrame(raf)
    prev = 0
    sound.pause(true)
    document
      .querySelectorAll<HTMLMediaElement>('.cs-cards :is(video,audio), #stardust-studio :is(video,audio)')
      .forEach((el) => el.pause())
    if (hands.state !== 'off') hands.stop()
  }
  function resume() {
    if (lost || document.hidden || disposed) return
    active = true
    prev = 0
    cancelAnimationFrame(raf)
    sound.pause(!!document.getElementById('send-panel'))
    raf = requestAnimationFrame(frame)
  }
  function dispose() {
    if (disposed) return
    pause()
    disposed = true
    release?.()
    ex.dispose()
    events.abort()
    ui.dispose()
    sound.dispose()
    for (const e of extensions) e.dispose?.()
    player.dispose()
  }
  window.addEventListener('resize', resize, { signal })
  window.visualViewport?.addEventListener('resize', resize, { signal })
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()), { signal })
  window.addEventListener('pagehide', (e) => (e.persisted ? pause() : dispose()), { signal })
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) {
        resize()
        resume()
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      lost = true
      pause()
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      player.restore?.()
      ex.display.restore()
      resize()
      resume()
    },
    { signal },
  )
  if (import.meta.hot) import.meta.hot.dispose(dispose)
  resize()
  if (!document.hidden) resume()
}
const initialGift = offline || giftPage(location)
window.addEventListener('hashchange', () => {
  if (initialGift || giftPage(location)) location.reload()
})
const managePhotos = !initialGift && new URLSearchParams(location.search).get('manage') === 'photos'
const boot = managePhotos ? import('./studio/cleanup').then((m) => m.showCleanup()) : start()
boot.catch(() => {
  const note = document.getElementById('notice')!
  note.textContent = managePhotos
    ? tr('相册管理未能载入，请刷新重试。')
    : tr('画面初始化失败，请刷新页面或在支持 WebGL2 的浏览器中打开。')
  note.classList.add('live')
})
