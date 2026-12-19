import './style.css'
import type { Target } from '../gestures/aim'
import { clamp } from '../utils/math'
import { HandPreview } from './hand-preview'
type Action = 'toggle' | 'hands' | 'music' | 'replay' | 'screen' | 'settings'
const paths = {
  settings:
    '<path d="M4 7h8m4 0h4M4 17h4m4 0h8"/><circle cx="14" cy="7" r="2.4"/><circle cx="10" cy="17" r="2.4"/>',
  toggle:
    '<path d="M11.8 2.5c.8 5.5 2.7 8.1 8.8 9.1-6.1 1-8 3.3-8.8 9.7-.7-6.4-2.6-8.7-8.5-9.7 5.9-1 7.8-3.6 8.5-9.1Z"/><path d="M19.2 2.6v4.3M17 4.8h4.4M4.4 16.8v3.6M2.6 18.6h3.6"/>',
  field:
    '<circle cx="5" cy="5" r="1.2"/><circle cx="19" cy="5" r="1.2"/><circle cx="5" cy="19" r="1.2"/><circle cx="19" cy="19" r="1.2"/><path d="M12 1.8v2M12 20.2v2M1.8 12h2M20.2 12h2M12 6.5q.6 5 5.5 5.5-5 .5-5.5 5.5Q11.4 12.5 6.5 12q5-.5 5.5-5.5Z"/>',
  hands:
    '<path d="m7 12.2-.4-6.8c-.1-2.2 3-2.4 3.1-.2l.4 5.1-.2-7.2c0-2.1 3-2.2 3.1-.1l.3 7.1.1-5.9c0-2.2 3-2.1 3 .1l.1 6.6.4-3.9c.2-2 3-1.8 2.9.4l-.2 7.2c-.1 4.8-2.9 7.4-6.8 7.4-3.2 0-5.2-1.5-7-4.1l-3-4.8c-1.1-1.8 1.1-3.6 2.6-2L7.2 13"/>',
  music:
    '<path d="M9 17.4V5.5L20 3v12M9 9l11-2.5"/><ellipse cx="6.1" cy="17.9" rx="2.9" ry="2.2" transform="rotate(-15 6 18)"/><ellipse cx="17" cy="15.45" rx="2.9" ry="2.2" transform="rotate(-15 17 15)"/>',
  mute: '<path d="M9.2 17.6v-5.8m0-5.8L20 3v11.8M12 9l8-1.9M3 3l18 18"/><ellipse cx="6.3" cy="18.1" rx="2.9" ry="2.15" transform="rotate(-15 6 18)"/><path d="M15 14.2c2.1-1.9 5-1.3 5 .9q0 1.1-1.3 1.9"/>',
  replay: '<path d="M4.1 9a8.3 8.3 0 1 1-.3 5.5M4 3.6 3.9 9 9.3 9"/><path d="M11 9.3v5.5l4-2.75Z"/>',
  screen: '<path d="M3.4 9V3.4H9M15 3.4h5.6V9m0 6v5.6H15m-6 0H3.4V15"/>',
  exit: '<path d="M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6"/>',
}
function svg(name: keyof typeof paths) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>'
}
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
    for (const a of ['toggle', 'hands', 'music', 'replay', 'settings', 'screen'] as const) {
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
    this.buttons.hands.id = 'hand-switch'
    this.morph(true)
    this.music(false)
    this.hands('off')
    this.icon('settings', 'settings', '个性化设置 · E')
    this.icon('replay', 'replay', '重播 · R')
    this.fullscreenChanged()
    document.addEventListener('fullscreenchange', this.fullscreenChanged, { signal })
    document.addEventListener('webkitfullscreenchange', this.fullscreenChanged, { signal })
    window.addEventListener('pointermove', this.wake, { signal, passive: true })
    window.addEventListener('pointerdown', this.wake, { signal, passive: true })
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.defaultPrevented || document.querySelector('dialog[open]')) return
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
  private icon(a: Action, name: keyof typeof paths, title: string, on?: boolean) {
    const el = this.buttons[a]
    el.innerHTML = svg(name)
    el.setAttribute('aria-label', title)
    el.title = title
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
    const hint = hit ? (hit.kind === 'gift' ? '捏合选中礼盒' : '捏合查看照片') : ''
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
      this.caption.style.left = (clamp(x, 76, innerWidth - 76) - x) + 'px'
    }
  }
  tracking(label: string) {
    this.preview.status(label)
  }
  hands = (state: 'on' | 'off' | 'loading', text?: string) => {
    this.handsOn = state === 'on'
    if (!this.handsOn) this.clearAim()
    const warming = state === 'loading' && !!this.preview.video.srcObject
    this.preview.active(state === 'on' || warming)
    if (state !== 'on') this.tracking(warming ? '正在识别' : '')
    this.icon('hands', 'hands', state === 'off' ? '开启手势控制 · H' : '关闭手势控制 · H', state === 'on')
    this.buttons.hands.setAttribute('aria-busy', String(state === 'loading'))
    if (text) this.toast(text)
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
      else this.toast('此浏览器不支持网页全屏，可添加至主屏幕')
    } catch {
      this.toast('当前浏览器限制了全屏显示')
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
