import { tr, sample } from '../i18n'
import './cards.css'
import { fibreTile, vignette } from './cards-art'
import { clamp, smooth } from '../utils/math'
import type { Gift, Photo } from '../studio'

const labels: Record<Gift['type'], string> = {
  tea: '奶茶兑换券',
  dinner: '晚餐邀请',
  travel: '旅行邀请',
  movie: '电影约会券',
  letter: '一封长信',
  audio: '专属语音',
  video: '珍藏视频',
  wish: '自定义愿望券',
}

function tag<T extends keyof HTMLElementTagNameMap>(name: T, style: string, content = '') {
  const el = document.createElement(name)
  el.className = style
  if (content) el.textContent = content
  return el
}

function dateLine(s: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return iso ? iso.slice(1).join(' . ') : s
}

function scroller(el: HTMLElement, label: string) {
  el.tabIndex = 0
  el.setAttribute('role', 'region')
  el.setAttribute('aria-label', label)
  return el
}

export class Cards {
  private readonly layer = tag('div', 'cs-cards')
  private paper?: HTMLElement
  private caption?: HTMLElement
  private line?: HTMLElement
  private full?: HTMLButtonElement
  private media?: HTMLMediaElement
  private reveal?: Animation
  private earlier = -1
  private shown = false
  private sheet = ''
  private playing = false

  constructor() {
    const block = (event: Event) => event.stopPropagation()
    for (const event of [
      'pointerdown',
      'pointermove',
      'pointerup',
      'pointercancel',
      'wheel',
      'click',
      'dblclick',
      'touchstart',
      'touchmove',
      'touchend',
    ])
      this.layer.addEventListener(event, block, { passive: true })
    this.layer.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation()
    })
    document.body.appendChild(this.layer)
  }

  photo(p: Photo) {
    p = sample(p)
    this.clear()
    const copy = (this.caption = scroller(tag('section', 'cs-photo-copy'), tr('照片回忆')))
    const meta = [dateLine(p.date), p.place].filter(Boolean)
    if (meta.length) copy.append(tag('div', 'cs-photo-meta', meta.join('   ·   ')))
    if (p.title) copy.append(tag('h2', 'cs-photo-title', p.title))
    if (p.text) copy.append(tag('p', 'cs-photo-note', p.text))
    this.layer.append(copy)
  }

  gift(g: Gift) {
    g = sample(g)
    this.clear()
    const el = (this.paper = tag('article', 'cs-paper'))
    el.setAttribute('aria-label', g.title || tr(labels[g.type]))
    el.dataset.kind = g.type
    this.sheet ||= fibreTile()
    el.style.setProperty('--cs-roughness', this.sheet)
    const art = vignette(g.type)
    art.className = 'cs-vignette'
    const top = tag('div', 'cs-type', tr(labels[g.type]))
    const heading = tag('h2', 'cs-dedication', g.title)
    const writing = scroller(tag('div', 'cs-writing'), g.type === 'letter' ? tr('书信正文') : tr('礼物内容'))
    const body = tag('p', 'cs-message', g.text)
    const text = tag('div', 'cs-wording')
    if (g.title) text.append(heading, tag('div', 'cs-flourish', '✦'))
    text.append(body)
    writing.append(text)
    el.append(art, top, writing)
    if (g.type === 'letter' && g.text) {
      this.line = body
      body.style.opacity = '0'
      const more = (this.full = tag('button', 'cs-full', tr('显示全文')))
      more.type = 'button'
      more.addEventListener('click', () => this.finishLetter())
      writing.addEventListener(
        'scroll',
        () => {
          if (writing.scrollTop > 1) this.finishLetter()
        },
        { passive: true },
      )
      el.append(more)
    } else if (g.type === 'audio' || g.type === 'video') {
      if (g.src) {
        const player = (this.media = tag(g.type, 'cs-player'))
        player.controls = true
        player.preload = 'metadata'
        player.setAttribute('aria-label', g.title || tr(labels[g.type]))
        if (player instanceof HTMLVideoElement) player.playsInline = true
        player.onplaying = () => this.setPlaying(true)
        player.onpause = player.onended = () => this.setPlaying(false)
        player.onerror = () => {
          this.setPlaying(false)
          player.replaceWith(tag('p', 'cs-media-missing', tr('此设备无法播放该文件')))
        }
        player.src = g.src
        el.append(player)
      } else {
        el.append(tag('p', 'cs-media-missing', g.type === 'video' ? tr('还没有附上视频') : tr('还没有附上语音')))
      }
    }
    el.style.visibility = 'hidden'
    el.inert = true
    this.layer.append(el)
  }

  private setPlaying(next: boolean) {
    if (this.playing === next) return
    this.playing = next
    document.dispatchEvent(new CustomEvent('stardust:media', { detail: next }))
  }

  // Measure the browser's real line boxes, including wrapped CJK lines.
  // No duplicated paragraphs or per-character timers are needed.
  private startLetter() {
    const line = this.line
    if (!line || this.shown) return
    this.shown = true
    line.style.opacity = '1'
    if (!line.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.finishLetter()
      return
    }
    const lineHeight = parseFloat(getComputedStyle(line).lineHeight)
    const n = Math.max(1, Math.ceil((line.scrollHeight - 0.6) / lineHeight))
    const keyframes: Keyframe[] = []
    const at = (row: number) => 'inset(0 0 ' + Math.max(0, ((n - row) * 100) / n) + '% 0)'
    const limit = Math.min(n, 256)
    for (let i = 0; i < limit; i++) {
      keyframes.push({ offset: i / limit, clipPath: at((i * n) / limit), easing: 'ease-out' })
      keyframes.push({ offset: (i + 0.64) / limit, clipPath: at(((i + 1) * n) / limit) })
    }
    this.reveal = line.animate(keyframes, { duration: Math.min(64000, n * 635), fill: 'both' })
    this.reveal.onfinish = () => this.finishLetter()
  }
  private finishLetter() {
    if (this.reveal) {
      this.reveal.onfinish = null
      this.reveal.cancel()
      this.reveal = undefined
    }
    this.shown = true
    if (this.line) this.line.style.opacity = '1'
    if (this.full) this.full.hidden = true
  }

  update(focus: number, open: number) {
    if (this.caption) {
      const opacity = smooth(0.49, 0.93, focus)
      if (this.earlier === opacity) return
      const copy = this.caption
      copy.style.opacity = String(opacity)
      copy.inert = opacity < 0.85
      copy.classList.toggle('cs-readable', opacity > 0.38)
      this.earlier = opacity
      return
    }
    const el = this.paper
    if (!el) return
    const t = clamp((open - 0.43) / 0.57)
    if (t === this.earlier) return
    if (t < 0.95 && t < this.earlier && this.media) this.media.pause()
    this.earlier = t
    el.inert = t < 0.89
    el.style.visibility = t > 0 ? 'visible' : 'hidden'
    if (t === 0) return
    const arc = smooth(0, 1, t)
    const curl = Math.sin(arc * Math.PI)
    const rise = 1 - arc
    const lift = 20 * rise - curl * 4.3
    const scale = 0.068 + 0.932 * arc + 0.033 * Math.sin(arc * Math.PI * 2)
    el.style.opacity = String(smooth(0, 0.24, t))
    el.style.transform =
      t >= 1
        ? 'none'
        : 'translate3d(' +
          -3.8 * curl +
          'vw,' +
          lift +
          'vh,0) scale(' +
          scale +
          ') rotateZ(' +
          (-7 * rise + 10 * curl) +
          'deg) rotateY(' +
          (54 * rise - 14 * curl) +
          'deg) rotateX(' +
          (-47 * rise + 7 * curl) +
          'deg) scaleX(' +
          (1 - 0.2 * rise) +
          ')'
    if (t > 0.62) this.startLetter()
  }

  clear() {
    this.finishLetter()
    if (this.media) {
      this.media.onerror = this.media.onpause = this.media.onended = this.media.onplaying = null
      this.media.pause()
      this.media.removeAttribute('src')
      this.media.load()
      this.media = undefined
    }
    this.setPlaying(false)
    this.full = this.line = this.paper = this.caption = undefined
    this.earlier = -1
    this.shown = false
    this.layer.replaceChildren()
  }

  dispose() {
    this.clear()
    this.layer.remove()
  }
}
