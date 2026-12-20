import { tr } from '../i18n'
import { GestureGuide } from './gesture-guide'
import type { Hand } from '../gestures/recognition'

const chains = [[0,1,2,3,4], [5,6,7,8], [9,10,11,12], [13,14,15,16], [17,18,19,20], [0,5,9,13,17,0]]

// Share the exact video element used by MediaPipe. Only landmarks are drawn
// to canvas. Camera pixels never need a separate frame buffer or stream.
export class HandPreview {
  readonly guide = new GestureGuide()
  readonly video = document.createElement('video')
  private panel = document.createElement('aside')
  private toggle = document.createElement('button')
  private label = document.createElement('span')
  private overlay = document.createElement('canvas')
  private ctx = this.overlay.getContext('2d')
  private compact = false
  private restoreAfterCard = false
  constructor() {
    this.panel.id = 'hand-preview'
    this.panel.hidden = true
    this.panel.setAttribute('aria-label', tr('手势识别'))
    const frame = document.createElement('div')
    frame.id = 'hand-mirror'
    frame.setAttribute('aria-hidden', 'true')
    this.video.playsInline = this.video.muted = true
    this.video.disablePictureInPicture = true
    this.video.addEventListener('resize', this.resize)
    frame.append(this.video, this.overlay)
    const bar = document.createElement('div')
    bar.className = 'hand-bar'
    this.toggle.className = 'mirror-toggle'
    this.toggle.type = 'button'
    this.toggle.setAttribute('aria-controls', frame.id)
    this.toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>'
    this.label.id = 'hand-state'
    this.label.setAttribute('role', 'status')
    this.toggle.prepend(this.label)
    this.toggle.onclick = () => {
      this.restoreAfterCard = false
      this.collapse(!this.compact)
    }
    this.collapse(false)
    bar.append(this.toggle, this.guide.toggle)
    this.panel.append(frame, bar, this.guide.element)
    document.body.append(this.panel)
  }
  refresh() {
    this.panel.setAttribute('aria-label', tr('手势识别'))
    this.collapse(this.compact)
    this.guide.refresh()
  }
  readingCard(reading: boolean) {
    // Leave the status pill available above the card on small screens.
    if (reading && !this.compact && matchMedia('(max-width: 600px), (max-height: 510px)').matches) {
      this.restoreAfterCard = true
      this.collapse(true)
    } else if (!reading && this.restoreAfterCard) {
      this.restoreAfterCard = false
      this.collapse(false)
    }
  }
  private collapse(compact: boolean) {
    this.compact = compact
    this.guide.setActive(!compact && !this.panel.hidden)
    this.panel.classList.toggle('compact', compact)
    const hint = compact ? tr('展开自拍预览') : tr('收起自拍预览，手势仍开启')
    this.toggle.setAttribute('aria-expanded', String(!compact))
    this.toggle.setAttribute('aria-label', hint)
    this.toggle.title = hint
  }
  private resize = () => {
    const aspect = this.video.videoWidth / this.video.videoHeight
    if (!(aspect > 0 && Number.isFinite(aspect))) return
    this.panel.style.setProperty('--camera-aspect', String(aspect))
    this.overlay.width = 480
    this.overlay.height = Math.round(480 / aspect)
  }
  active(on: boolean) {
    this.panel.hidden = !on
    this.guide.setActive(on && !this.compact)
    if (on) {
      this.resize()
      this.status(tr('请将手移入画面'))
    } else {
      this.ctx?.clearRect(0, 0, this.overlay.width, this.overlay.height)
      this.label.textContent = ''
    }
  }
  status(label: string) {
    if (this.label.textContent !== label) this.label.textContent = label
  }
  draw(hands: Hand[], origin?: number) {
    const c = this.ctx
    if (!c || this.panel.hidden || this.compact) return
    const { width: w, height: h } = this.overlay
    c.clearRect(0, 0, w, h)
    c.save()
    if (origin !== undefined) {
      const x = origin * w
      c.fillStyle = '#fadb8430'
      c.fillRect(x - .055*w, 0, .11*w, h)
      c.strokeStyle = '#fff1beeb'
      c.lineWidth = 2.5
      c.setLineDash([9, 7])
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, h)
      c.stroke()
      c.setLineDash([])
    }
    c.lineJoin = c.lineCap = 'round'
    c.shadowColor = '#1d0c00'
    c.shadowBlur = 4
    for (const hand of hands) {
      const points = hand.points.map(p => [(1 - p.x) * w, p.y * h])
      c.beginPath()
      for (const chain of chains) {
        c.moveTo(points[chain[0]][0], points[chain[0]][1])
        for (let i = 1; i < chain.length; ++i)
          c.lineTo(points[chain[i]][0], points[chain[i]][1])
      }
      c.lineWidth = 3.2
      c.strokeStyle = '#ffdc8a'
      c.stroke()
      c.fillStyle = '#fff8df'
      for (let i = 0; i < points.length; i++) {
        c.beginPath()
        c.arc(points[i][0], points[i][1], i % 4 === 0 ? 6 : 3.4, 0, Math.PI * 2)
        c.fill()
      }
      if (origin !== undefined) {
        const x = (points[0][0] + points[9][0]) / 2
        const y = (points[0][1] + points[9][1]) / 2
        c.beginPath()
        c.arc(x, y, 10, 0, Math.PI * 2)
        c.fill()
        c.stroke()
      }
    }
    c.restore()
  }
  dispose() {
    this.video.removeEventListener('resize', this.resize)
    this.guide.setActive(false)
    this.panel.remove()
  }
}
