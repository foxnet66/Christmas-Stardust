import { tr, onLanguage } from '../i18n'
import { loadSettings, markOpened, openEditor, releaseSettings, type Settings } from '../studio'
import type { Player } from '../core/player'
import type { Controls } from '../ui/controls'
import type { Sound } from '../audio/score'
import { Journey, same, FILM, place, type Selection } from './journey'
import { pickTarget, lockMs } from '../gestures/aim'
import { clamp, smooth } from '../utils/math'
import { Album } from './library'
import { Display } from './display'
import { Cards } from './cards'
import './experience.css'

function glyph(path: string) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'
}
export class Experience {
  readonly j = new Journey()
  readonly display: Display
  private cards = new Cards()
  private data?: Settings
  private album?: Album
  private pending?: Album
  private complete = false
  private disposed = false
  private blockedTime = 0
  private readonly manualPointers = new Set<number>()
  private lastHand?: Selection
  private hoverTime = 0
  private revealed = false
  private queued = false
  private swapped = false
  private root = document.createElement('div')
  private shield = document.createElement('div')
  private text = document.createElement('div')
  private counter = document.createElement('span')
  private badge = document.createElement('button')
  private stop = new AbortController()
  private tapped = 0
  private buttons: Record<string, HTMLButtonElement> = {}
  private replayTime = 0
  constructor(
    private canvas: HTMLCanvasElement,
    private player: Player,
    private ui: Pick<Controls, 'group' | 'toast' | 'handsOn' | 'morph'> & {
      preview: { readingCard(on: boolean): void }
    },
    private sound: Sound,
    private interrupt: () => void,
  ) {
    this.display = new Display(player, canvas)
    const root = this.root,
      signal = this.stop.signal
    root.id = 'exhibit'
    root.hidden = true
    this.shield.className = 'ex-touch'
    this.text.className = 'ex-note'
    this.text.setAttribute('aria-live', 'polite')
    this.counter.className = 'ex-count'
    this.badge.id = 'star-replay'
    onLanguage(() => {
      this.badge.textContent = tr('✧　重播祝福')
    }, signal)
    this.badge.hidden = true
    this.badge.onclick = () => this.play()
    root.append(this.shield, this.text, this.counter)
    document.body.append(root, this.badge)
    const make = (id: string, label: string, icon: string, action: () => void) => {
      const b = document.createElement('button')
      b.className = 'ex-' + id
      if (icon) b.innerHTML = glyph(icon)
      onLanguage(() => {
        b.title = tr(label)
        b.setAttribute('aria-label', b.title)
        if (!icon) b.textContent = b.title
      }, signal)
      b.onclick = action
      root.append(b)
      this.buttons[id] = b
    }
    make('close', '收起 · Esc', 'M6 6l12 12M18 6L6 18', () => this.close())
    make('prev', '上一张', 'M15 5l-7 7 7 7', () => this.turn(-1))
    make('next', '下一张', 'M9 5l7 7-7 7', () => this.turn(1))
    make('skip', '跳过', '', () => this.skip())
    make('again', '重播祝福', 'M4 10a8.2 8.2 0 1 1 1 7M4 4v6h6', () => this.restart())
    make('play', '欣赏祝福', '', () => this.close())
    this.text.onclick = () => this.open()
    this.bindManualGuard(signal)
    this.bindShield()
    window.addEventListener('keydown', this.key, { signal, capture: true })
    canvas.addEventListener(
      'pointerleave',
      () => {
        if (!this.lastHand) this.unhover()
      },
      { signal },
    )
    canvas.addEventListener('pointerdown', () => this.unhover(), { signal })
    document.addEventListener('stardust:media', (e) => sound.duck((e as CustomEvent<boolean>).detail), {
      signal,
    })
    this.sync()
  }
  async load(data?: Settings, film = false) {
    const s = data ?? (await loadSettings())
    if (this.disposed) {
      releaseSettings(s)
      return
    }
    this.pending?.dispose()
    const album = (this.pending = new Album(s.photos, this.ui.toast))
    await album.prepare()
    if (this.disposed || album !== this.pending) return
    this.pending = undefined
    this.display.assign(s, album)
    this.album?.dispose()
    this.album = album
    this.data = s
    this.complete = true
    this.sound.track(s.music)
    if (data) {
      this.j.phase = 'tree'
      this.replayTime = 0
      if (film) {
        if (this.player.seq.intro || !this.player.seq.target) this.player.seq.set(true)
        this.play()
      } else {
        this.player.replay()
        this.ui.morph(true)
      }
    }
    this.sync()
  }
  // Capture before the card, video or canvas handlers stop propagation.
  // A stationary finger can stay down much longer than the cooldown.
  private bindManualGuard(signal: AbortSignal) {
    const options = { signal, capture: true, passive: true }
    const pause = () => {
      this.blockedTime = performance.now() + 480
      if (this.lastHand) this.unhover()
    }
    const release = (e: PointerEvent) => {
      if (this.manualPointers.delete(e.pointerId)) pause()
    }
    window.addEventListener(
      'pointerdown',
      (e) => {
        // Switching the guide or preview never takes control of the scene.
        if (
          e.button !== 0 ||
          (e.target instanceof Element && e.target.closest('#hand-preview, #hand-switch'))
        )
          return
        this.manualPointers.add(e.pointerId)
        pause()
      },
      options,
    )
    window.addEventListener('pointerup', release, options)
    window.addEventListener('pointercancel', release, options)
    window.addEventListener('wheel', pause, options)
    window.addEventListener(
      'blur',
      () => {
        this.manualPointers.clear()
        pause()
      },
      options,
    )
  }
  get context() {
    return this.player.held || this.manualPointers.size || performance.now() < this.blockedTime
      ? ('blocked' as const)
      : this.j.context
  }
  get busy() {
    return this.j.blocked
  }
  private lock() {
    this.interrupt()
    this.unhover()
    this.player.held = false
    this.player.idle = this.player.speed = 0
    this.player.u.uPointer.value.z = 0
    this.replayTime = 0
  }
  private unhover() {
    this.display.hover = undefined
    this.lastHand = undefined
    this.canvas.style.cursor = ''
  }
  get handTarget() {
    if (!this.lastHand || this.context !== 'tree' || performance.now() - this.hoverTime > lockMs) return
    return this.display.hits.find((hit) => same(this.lastHand, hit))
  }
  holdTarget() {
    if (this.handTarget) this.hoverTime = performance.now()
  }
  releaseHand() {
    if (this.lastHand) this.unhover()
  }
  point(x: number, y: number, hand = false) {
    if (this.busy || this.player.held) return
    const now = performance.now()
    // A small mouse movement must not steal focus as the hand starts pinching.
    if (!hand && this.handTarget) return
    const item = hand ? pickTarget(this.display.hits, x, y, this.handTarget) : this.display.hit(x, y, 3)
    this.lastHand = hand ? item : undefined
    this.display.hover = item
    this.hoverTime = now
    this.canvas.style.cursor = item ? 'pointer' : ''
  }
  tap(x: number, y: number) {
    if (this.busy) return true
    const item = this.display.hit(x, y, 6)
    return item ? this.select(item) : false
  }
  confirm() {
    if (this.context === 'blocked') return false
    if (this.j.phase === 'inspect' && this.j.selected?.kind === 'gift') {
      this.open()
      return true
    }
    const hit = this.handTarget
    return !!hit && this.select(hit)
  }
  select(item: Selection) {
    if (!this.data || !this.complete || !this.j.select({ kind: item.kind, index: item.index })) return false
    this.lock()
    this.display.zoom = 1
    if (item.kind === 'photo') {
      this.album?.focus(item.index)
      this.cards.photo(this.data.photos[item.index])
      this.sound.cue('memory')
    } else {
      this.cards.gift(this.data.gifts[item.index])
      this.sound.cue('touch')
    }
    this.sync()
    return true
  }
  private open() {
    if (!this.j.unwrap()) return
    this.sound.cue('unlock')
    this.sync()
  }
  turn(step: number) {
    if (this.data && this.j.turn(step, this.data.photos.length)) {
      this.swapped = false
      this.display.onPage(this.j.previous!.index, this.j.selected!.index)
      this.display.zoom = 1
      this.sound.cue('memory')
      this.sync()
    }
  }
  zoom(factor: number) {
    if (this.j.context === 'photo') this.display.zoom = clamp(this.display.zoom * factor, 0.74, 2.65)
  }
  close() {
    if (this.j.phase === 'film') {
      this.skip()
      return
    }
    if (!this.j.selected) return
    this.j.close()
    this.display.zoom = 1
    this.sync()
  }
  private sync() {
    const j = this.j,
      item = j.selected,
      film = j.phase === 'film',
      photo = item?.kind === 'photo'
    this.ui.preview.readingCard(j.phase === 'opening' || j.phase === 'read' || j.phase === 'closing')
    this.root.hidden = !item && !film
    this.root.classList.toggle('film', film)
    this.ui.group.inert = j.blocked
    this.ui.group.classList.toggle('concealed', j.blocked)
    this.badge.hidden = this.replayTime <= 0 || j.blocked
    for (const id in this.buttons) {
      this.buttons[id].hidden = !!(id === 'close'
        ? film
        : id === 'skip' || id === 'again'
          ? !film
          : id === 'play'
            ? !(this.queued && j.phase === 'read')
            : !photo || this.data!.photos.length < 2)
    }
    this.counter.textContent = photo
      ? String(item!.index + 1).padStart(2, '0') +
        '   /   ' +
        String(this.data!.photos.length).padStart(2, '0')
      : ''
    this.giftPrompt()
    this.text.hidden = !this.text.textContent
  }
  giftPrompt(waiting = false) {
    const inspect = this.j.phase === 'inspect' && this.j.selected?.kind === 'gift'
    const copy = !inspect
      ? ''
      : !this.ui.handsOn
        ? tr('轻触礼盒，打开惊喜')
        : waiting
          ? tr('先松开拇指和食指')
          : tr('再捏一次，打开礼盒')
    if (this.text.textContent !== copy) this.text.textContent = copy
    this.text.classList.toggle('gesture', this.ui.handsOn && inspect)
  }
  receiving = false
  sender?: (s: Settings, done: () => void) => Promise<void>
  send() {
    if (this.busy || this.receiving || !this.sender) return
    if (!this.data || !this.complete) {
      this.ui.toast(tr('正在载入相册，请稍候'))
      return
    }
    this.lock()
    this.j.phase = 'editor'
    this.sync()
    this.sound.pause(true)
    const finish = () => {
      if (this.disposed) return
      this.j.phase = 'tree'
      this.sync()
      if (!document.hidden) this.sound.pause(false)
    }
    void this.sender(this.data, finish).catch(() => {
      finish()
      this.ui.toast(tr('操作未完成，请重试'))
    })
  }
  edit() {
    if (this.receiving) return
    if (this.busy) return
    if (!this.complete || !this.data) {
      this.ui.toast(tr('正在载入相册，请稍候'))
      return
    }
    this.lock()
    this.j.phase = 'editor'
    this.sync()
    openEditor(this.data, {
      cancel: () => {
        this.j.phase = 'tree'
        this.sync()
      },
      toast: this.ui.toast,
      preview: (s, film, send) => {
        this.complete = false
        void this.load(s, film)
          .then(() => {
            if (send) this.send()
          })
          .catch(() => {
            this.j.phase = 'tree'
            this.ui.toast(tr('素材载入失败，请刷新后重试'))
            this.sync()
          })
      },
    })
  }
  heart() {
    if (this.j.context === 'photo' || this.j.context === 'gift') {
      this.queued = true
      this.close()
    } else this.play()
  }
  play() {
    if (!this.complete || !this.data || !this.album || !this.j.start()) return
    this.lock()
    this.queued = false
    this.revealed = false
    this.display.beginFilm()
    if (!this.player.seq.target) this.player.seq.set(true)
    this.ui.morph(true)
    this.sound.cue('memory')
    this.sync()
  }
  private restart() {
    if (this.j.phase !== 'film') return
    this.display.endFilm()
    this.j.stop()
    this.play()
  }
  private skip() {
    if (this.j.phase !== 'film') return
    this.display.endFilm()
    this.j.stop()
    if (!this.player.seq.target) this.player.seq.set(true)
    this.ui.morph(true)
    this.replayTime = 9
    this.sync()
    this.player.idle = 0
  }
  private key = (e: KeyboardEvent) => {
    if (
      e.target instanceof HTMLSelectElement ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.repeat ||
      e.isComposing ||
      this.j.phase === 'editor'
    )
      return
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (e.target instanceof HTMLMediaElement && e.code !== 'Escape') return
    if (!this.busy) {
      if (e.code === 'KeyB') this.play()
      else if (/^Digit[1-5]$/.test(e.code) && this.player.seq.stage === 'tree') {
        const idx = Number(e.key) - 1
        if (!Number.isInteger(idx)) return
        const a = this.player.yaw + place('gift', idx, 0).az
        this.player.yaw -= Math.atan2(Math.sin(a), Math.cos(a))
        this.player.speed = this.player.idle = 0
      } else return
    } else if (e.code === 'Escape') this.close()
    else if (e.code === 'ArrowRight') this.turn(1)
    else if (e.code === 'ArrowLeft') this.turn(-1)
    else if (e.code === 'Enter' || e.code === 'Space') this.open()
    else if (e.code === 'KeyR' && this.j.phase === 'film') this.restart()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  private bindShield() {
    const panel = this.shield
    let x = 0,
      y = 0,
      multi = false,
      dragged = false,
      gap = 0
    let owner: Selection | undefined
    const pointers = new Map<number, PointerEvent>()
    const span = () => {
      const [a, b] = pointers.values()
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    }
    window.addEventListener('blur', () => pointers.clear(), { signal: this.stop.signal })
    panel.onpointerdown = (e) => {
      if (e.button !== 0 || (this.j.phase !== 'inspect' && this.j.phase !== 'read')) return
      panel.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, e)
      if (pointers.size === 1) {
        owner = this.j.selected
        dragged = false
        x = e.clientX
        y = e.clientY
        multi = false
        this.tapped = e.timeStamp
      } else {
        gap = span()
        multi = true
      }
    }
    panel.onpointermove = (e) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, e)
      if (Math.hypot(e.clientX - x, e.clientY - y) > 12) dragged = true
      if (pointers.size > 1 && owner === this.j.selected) {
        const now = span()
        if (gap > 8 && now > 8) this.zoom(now / gap)
        gap = now
      }
    }
    panel.onpointercancel = panel.onlostpointercapture = (e) => {
      if (pointers.delete(e.pointerId)) multi = true
    }
    panel.onpointerup = (e) => {
      if (!pointers.delete(e.pointerId) || multi || pointers.size || owner !== this.j.selected) return
      const dx = e.clientX - x,
        dy = e.clientY - y
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.35) {
        this.turn(-dx)
        return
      }
      if (dragged || Math.hypot(dx, dy) > 12 || e.timeStamp - this.tapped > 560) return
      if (this.j.phase !== 'read' && this.j.phase !== 'inspect') return
      if (this.display.hit(x, y, 8)) this.open()
      else this.close()
    }
    panel.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoom(Math.exp(-clamp(e.deltaY, -320, 320) * 0.0016))
      },
      { passive: false },
    )
  }
  before(dt: number) {
    const j = this.j,
      old = j.phase,
      before = j.cinema
    if (this.replayTime > 0 && (this.replayTime -= dt) <= 0) this.badge.hidden = true
    if (this.display.hover && performance.now() - this.hoverTime > (this.lastHand ? lockMs : 3800))
      this.unhover()
    if (this.busy || this.display.hover) this.player.idle = 0
    j.step(dt)
    if (old === 'album' && !this.swapped && j.slide >= 0.49) {
      this.swapped = true
      this.album!.focus(j.selected!.index)
      this.cards.photo(this.data!.photos[j.selected!.index])
    }
    if (old === 'opening' && j.phase === 'read') {
      const i = j.selected!.index
      if (!this.data!.opened.includes(i)) {
        this.data!.opened.push(i)
        if (!this.receiving) void markOpened(i)
        this.queued = this.data!.opened.length === 5
      }
      this.sound.cue('chord')
    }
    if (old === 'home' && j.phase === 'tree') {
      this.cards.clear()
      this.album?.focus(-1)
      if (this.queued) this.play()
    }
    if (j.phase === 'film') {
      const t = j.cinema
      if (before < 4 && t >= 4) this.player.seq.set(false)
      if (before < 5.1 && t >= 5.1) this.sound.cue('climax')
      if (!this.revealed && t >= 10.42) {
        this.revealed = true
        this.sound.cue('burst')
      }
      if (before < 11.7 && t >= 11.7) this.player.seq.set(true)
      if (t >= FILM) this.skip()
    }
    if (j.phase !== old) this.sync()
    const t = j.cinema
    const dark = 0.56 * smooth(1.25, 4, t) + 0.205 * smooth(4, 4.9, t)
    this.player.u.uBackdrop.value.set(j.focus, Math.max(j.focus * 0.78, dark * (1 - smooth(11.7, 13.67, t))))
  }
  after(dt: number) {
    this.display.render(this.j, dt)
    const j = this.j
    const visibility = j.phase === 'album' ? Math.abs(j.slide * 2 - 1) : j.focus
    const hideCopy = j.selected?.kind === 'photo' ? this.display.photoDetail : 0
    this.cards.update(visibility * (1 - hideCopy), j.opening)
  }
  dispose() {
    this.disposed = true
    this.stop.abort()
    this.cards.dispose()
    this.display.dispose()
    this.root.remove()
    this.badge.remove()
    this.album?.dispose()
    this.pending?.dispose()
    if (this.data) releaseSettings(this.data)
  }
}
