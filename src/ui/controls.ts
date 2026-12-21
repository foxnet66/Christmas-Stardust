import { say } from '../send/copy'
import { giftPage } from '../send/address'
const receiving = import.meta.env.OFFLINE_GIFT || giftPage(location)
import { tr, languageMenu, onLanguage } from '../i18n'
import './style.css'
import type { Target } from '../gestures/aim'
import { clamp } from '../utils/math'
import { HandPreview } from './hand-preview'
type Action = 'toggle' | 'hands' | 'music' | 'replay' | 'screen' | 'settings' | 'send'
import { svg } from './icons'
type FullDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }
export class Controls {
  group = document.getElementById('controls')!
  private notice = document.getElementById('notice')!
  readonly preview = new HandPreview()
  private target = document.createElement('div')
  private caption = document.createElement('span')
  private cursor?: { x: number; y: number; time: number; ready: boolean }
  handsOn = false
  private buttons = {} as Record<Action, HTMLButtonElement>
  private waiting = 0
  private hide = 0
  private close = new AbortController()
  constructor(private action: (k: Action | 'gather' | 'scatter') => void) {
    this.target.id = 'hand-target'
    this.target.setAttribute('aria-hidden', 'true')
    this.target.innerHTML = '<i></i><b></b>'
    this.target.append(this.caption)
    this.target.hidden = true
    document.body.append(this.target)
    const signal = this.close.signal
    for (const a of ['toggle', 'hands', 'music', 'replay', 'settings', 'screen', 'send'] as const) {
      const button = (this.buttons[a] = document.createElement('button'))
      button.type = 'button'
      button.addEventListener(
        'click',
        () => {
          this.wake()
          this.action(a)
          if (!button.matches(':focus-visible')) button.blur()
        },
        { signal },
      )
      this.group.appendChild(button)
    }
    this.buttons.send.id = 'send'
    this.buttons.send.hidden = receiving
    this.buttons.settings.hidden = receiving
    this.icon('send', 'send', say('send'))
    this.buttons.hands.id = 'hand-switch'
    if (import.meta.env.OFFLINE_GIFT) this.buttons.hands.hidden = true
    this.morph(true)
    this.music(false)
    this.hands('off')
    this.icon('settings', 'settings', '个性化设置 · E')
    this.icon('replay', 'replay', '重播 · R')
    this.fullscreenChanged()
    languageMenu(this.group, signal)
    onLanguage(() => {
      this.icon('send', 'send', say('send'))
      this.preview.refresh()
      this.notice.classList.remove('live')
      for (const button of Object.values(this.buttons)) {
        button.title = tr(button.dataset.label!)
        button.setAttribute('aria-label', button.title)
      }
    }, signal)
    document.addEventListener('fullscreenchange', this.fullscreenChanged, { signal })
    document.addEventListener('webkitfullscreenchange', this.fullscreenChanged, { signal })
    window.addEventListener('pointermove', this.wake, { signal, passive: true })
    window.addEventListener('pointerdown', this.wake, { signal, passive: true })
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          document.getElementById('gift-error') ||
          document.getElementById('send-panel') ||
          e.target instanceof HTMLSelectElement ||
          e.defaultPrevented ||
          document.querySelector('dialog[open]')
        )
          return
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return
        if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
        const keys: Record<string, Action | 'gather' | 'scatter'> = {
          KeyG: 'gather',
          KeyS: 'scatter',
          Space: 'toggle',
          KeyH: 'hands',
          KeyM: 'music',
          KeyR: 'replay',
          KeyF: 'screen',
          KeyE: 'settings',
        }
        if (keys[e.code]) {
          e.preventDefault()
          this.wake()
          this.action(keys[e.code])
        }
      },
      { signal },
    )
    this.wake()
  }
  wake = () => {
    clearTimeout(this.waiting)
    this.group.classList.remove('dim')
    this.waiting = window.setTimeout(() => this.group.classList.add('dim'), 3000)
  }
  toast = (s: string) => {
    this.notice.textContent = s
    this.notice.classList.add('live')
    clearTimeout(this.hide)
    this.hide = window.setTimeout(() => this.notice.classList.remove('live'), 3100)
  }
  private icon(a: Action, name: Parameters<typeof svg>[0], title: string, on?: boolean) {
    const el = this.buttons[a]
    el.innerHTML = svg(name)
    el.dataset.label = title
    el.title = tr(title)
    el.setAttribute('aria-label', el.title)
    if (on !== undefined) el.setAttribute('aria-pressed', String(on))
  }
  morph(together: boolean) {
    this.icon('toggle', together ? 'field' : 'toggle', together ? '散开 · S' : '聚拢 · G')
  }
  music(on: boolean) {
    this.icon('music', on ? 'music' : 'mute', on ? '静音 · M' : '开启音乐 · M', on)
  }
  aim(x: number, y: number, ready = true) {
    this.cursor = { x, y, ready, time: performance.now() }
  }
  clearAim() {
    this.cursor = undefined
    this.target.hidden = true
  }
  showAim(hit?: Target) {
    const pos = this.cursor
    if (!hit && (!pos || performance.now() - pos.time > 320)) {
      if (!this.target.hidden) this.clearAim()
      return
    }
    const x = clamp(hit?.x ?? pos!.x, 23, innerWidth - 23)
    const y = clamp(hit?.y ?? pos!.y, 23, innerHeight - 23)
    const size = hit ? clamp(Math.max(hit.w, hit.h) + 16, 60, 150) : pos!.ready ? 42 : 30
    const hint = hit ? (hit.kind === 'gift' ? tr('捏合选中礼盒') : tr('捏合查看照片')) : ''
    const el = this.target
    if (el.hidden) el.hidden = false
    el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    el.style.setProperty('--size', Math.round(size) + 'px')
    el.classList.toggle('on', !!hit)
    el.classList.toggle('guide', !hit && !pos?.ready)
    if (this.caption.textContent !== hint) this.caption.textContent = hint
    if (hit) {
      const offset = (size / 2 + 27) * (y < size / 2 + 55 ? 1 : -1)
      this.caption.style.top = offset + 'px'
      this.caption.style.left = clamp(x, 76, innerWidth - 76) - x + 'px'
    }
  }
  tracking(label: string) {
    this.preview.status(tr(label))
  }
  hands = (state: 'on' | 'off' | 'loading', text?: string) => {
    this.handsOn = state === 'on'
    if (!this.handsOn) this.clearAim()
    const warming = state === 'loading' && !!this.preview.video.srcObject
    this.preview.active(state === 'on' || warming)
    if (state !== 'on') this.tracking(warming ? '正在识别' : '')
    this.icon('hands', 'hands', state === 'off' ? '开启手势控制 · H' : '关闭手势控制 · H', state === 'on')
    this.buttons.hands.setAttribute('aria-busy', String(state === 'loading'))
    if (text) this.toast(tr(text))
  }
  private fullscreenChanged = () => {
    const d = document as FullDocument,
      full = !!(d.fullscreenElement || d.webkitFullscreenElement)
    this.icon('screen', full ? 'exit' : 'screen', full ? '退出全屏 · F' : '全屏 · F', full)
  }
  async fullscreen() {
    const d = document as FullDocument
    const el = d.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
    try {
      if (d.fullscreenElement) await d.exitFullscreen()
      else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.()
      else if (el.requestFullscreen) await el.requestFullscreen()
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
      else this.toast(tr('此浏览器不支持网页全屏，可添加至主屏幕'))
    } catch {
      this.toast(tr('当前浏览器限制了全屏显示'))
    }
  }
  dispose() {
    this.close.abort()
    this.preview.dispose()
    this.target.remove()
    clearTimeout(this.waiting)
    clearTimeout(this.hide)
    this.group.replaceChildren()
    this.notice.classList.remove('live')
  }
}
