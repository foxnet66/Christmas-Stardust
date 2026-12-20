import { tr } from '../i18n'
import { gsap } from 'gsap'
import type { GestureContext } from '../gestures/recognition'

// Original line drawings, local to a 40 × 48 box.
const palm = '<path d="M14 45Q10 42 7 35L2 25C.4 21 4 19 7 22L12 28 9 10C8 5 13 4 14 9L17 21 16 5C16 .7 21 .5 21 5L22 20 24 7C25 3 30 4 29 9L28 22 32 13C34 9 38 11 37 15L34 32Q33 40 29 45Z"/><path fill="none" d="M12 28Q19 28 20 35"/>'
const fist = '<path d="M11 44 5 33 5 21Q6 15 12 17L12 13C12 9 18 9 19 13 20 7 26 8 26 13 28 9 33 11 33 16 36 14 39 16 38 20L36 33 30 44Z"/><path d="M6 26Q6 20 11 20H23Q26 24 21 26L15 27Q21 29 21 34M19 13V20M26 13V24Q29 28 32 24L33 16M32 24Q36 27 38 23"/>'
const point = '<path d="M13 45 3 27C1 22 5 20 9 24L13 28 12 6C12 1 18 1 18 6L19 22C20 17 25 18 26 22 27 19 32 20 32 24 36 22 39 25 38 29L35 39 31 45Z"/><path d="M26 22V27M32 24V29"/>'
const pinch = '<path d="M12 45 5 31Q2 25 6 21L12 15C16 12 19 16 16 19L12 24Q24 29 22 17L16 12Q11 11 13 7Q16 4 23 9L28 15Q31 11 34 16L38 24Q40 34 31 45Z"/><path d="M28 15 32 23M12 24Q18 26 18 32"/><circle cx="13" cy="14" r="2.8" fill="#fff3c4"/>'
const halfHeart = '<path d="M6 44 3 30C1 23 8 13 17 8Q25 3 32 9L40 16Q40 21 35 19L28 15Q23 12 18 18L15 24Q27 29 39 36C42 40 38 43 34 41L19 36 16 45Z"/>'
const hand = (shape: string, x: number, mirror = false) =>
  '<g class="palm"><g transform="translate('+ (x+(mirror?20:-20)) +' 4) scale('+(mirror?-1:1)+' 1)">'+shape+'</g></g>'
const arrows = '<path fill="none" d="M10 28H30M16 22 10 28 16 34M126 28H146M140 22 146 28 140 34"/>'
const double = hand(palm, 52) + hand(palm, 104, true)
const lessons = {
  wave: ['左右旋转', '越过金色区域换向', '<rect x="69" y="1" width="18" height="54" rx="3" stroke="none" fill="#ffcd6826"/><path opacity=".55" stroke-dasharray="3 4" d="M78 1V55"/>'+arrows+hand(palm,78)],
  stretch: ['双手缩放', '拉开放大 · 靠近缩小', double],
  pinch: ['捏住再上下移', '向上放大 · 向下缩小', '<path fill="none" d="M46 8V48M41 13 46 8 51 13M41 43 46 48 51 43"/>'+hand(pinch,84)],
  gather: ['握拳聚拢', '保持约 0.4 秒', hand(fist,78)],
  scatter: ['张掌散开', '重新张掌停稳 0.6 秒', hand(palm,78)],
  select: ['食指瞄准礼盒', '金圈锁定后捏一下', hand(point,78)+hand(pinch,78)],
  burst: ['星尘绽放', '双掌张开 · 停稳不动', double],
  heart: ['隐藏祝福', '双手比心约半秒', hand(halfHeart,58)+hand(halfHeart,98,true)],
  album: ['切换照片', '向左或向右挥动', arrows+hand(palm,78)],
  open: ['打开礼盒', '松开后再捏合一次', hand(point,78)+hand(pinch,78)],
  close: ['收起展示', '张掌停稳约半秒', hand(palm,78)],
}
type Lesson = keyof typeof lessons
const pages: Record<'tree'|'photo'|'gift', Lesson[]> = {
  tree: ['select', 'wave', 'stretch', 'pinch', 'gather', 'scatter', 'burst', 'heart'],
  photo: ['album', 'stretch', 'close'],
  gift: ['open', 'close'],
}

export class GestureGuide {
  readonly element = document.createElement('div')
  readonly toggle = document.createElement('button')
  private mode: keyof typeof pages = 'tree'
  private page = 0
  private active = false
  private timer = 0
  private animation?: gsap.core.Timeline
  private readonly demo = document.createElement('div')
  private readonly reduce = matchMedia('(prefers-reduced-motion: reduce)')
  constructor() {
    this.element.id = 'hand-guide'
    this.toggle.type = 'button'
    this.toggle.className = 'guide-toggle'
    this.toggle.setAttribute('aria-controls', this.element.id)
    this.toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20"/></svg>'
    this.toggle.onclick = () => this.show(this.element.hidden)
    this.demo.className = 'guide-demo'
    this.demo.setAttribute('aria-label',tr('手势示范'))
    const arrow = (dir: number) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-label', dir < 0 ? tr('上一个手势') : tr('下一个手势'))
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(dir<0?'M15 6 9 12 15 18':'M9 6 15 12 9 18')+'"/></svg>'
      button.onclick = () => this.move(dir, true)
      return button
    }
    this.element.append(arrow(-1), this.demo, arrow(1))
    this.show(true)
  }
  refresh() {
    this.demo.setAttribute('aria-label',tr('手势示范'))
    this.element.firstElementChild?.setAttribute('aria-label',tr('上一个手势'))
    this.element.lastElementChild?.setAttribute('aria-label',tr('下一个手势'))
    this.show(!this.element.hidden)
  }
  private show(show: boolean) {
    this.element.hidden = !show
    const title = show ? tr('收起手势示范') : tr('展开手势示范')
    this.toggle.title = title
    this.toggle.setAttribute('aria-label', title)
    this.toggle.setAttribute('aria-expanded', String(show))
    this.play()
  }
  setActive(active: boolean) {
    this.active = active
    this.page = 0
    this.play()
  }
  private aimingGift = false
  context(mode: GestureContext, aimingGift = false) {
    const acquired = aimingGift && !this.aimingGift
    this.aimingGift = aimingGift
    if (mode === 'blocked' || (mode === this.mode && !acquired)) return
    this.mode = mode
    this.page = 0
    this.play()
  }
  private move(dir: number, manual = false) {
    const n = pages[this.mode].length
    this.page = (this.page + n + dir) % n
    this.play(manual)
  }
  private play(manual = false) {
    window.clearTimeout(this.timer)
    this.animation?.kill()
    if (!this.active || this.element.hidden) return
    const list = pages[this.mode], key = list[this.page]
    const [title, caption, art] = lessons[key]
    const sparks = ['scatter','burst','gather'].includes(key)
    const dust = sparks ? Array.from({length:12},(_,i) => {
      const x = 78+Math.cos(i*Math.PI/6)*69, y = 28+Math.sin(i*Math.PI/6)*25
      return '<circle cx="'+x+'" cy="'+y+'" r="1.5" stroke="none" fill="#ffe9a3"/>'
    }).join('') : ''
    this.demo.innerHTML = '<svg viewBox="0 0 156 56" aria-hidden="true"><g class="dust">'+dust+'</g>'+art+'</svg><strong>'+tr(title)+'</strong><small>'+tr(caption)+'</small>'
    const hands = this.demo.querySelectorAll('.palm')
    const reduced = this.reduce.matches
    if (reduced) {
      if (key === 'select' || key === 'open') hands[0].setAttribute('opacity','0')
      return
    }
    const tl = this.animation = gsap.timeline({repeat:-1, repeatDelay:.32, defaults:{ease:'sine.inOut'}})
    if (key === 'wave' || key === 'album') {
      for (const x of [33,0,-33,0]) tl.to(hands,{x,duration:.54})
    } else if (key === 'stretch' || key === 'heart') {
      const d = key === 'stretch' ? 20 : 10
      tl.fromTo(hands,{x:i=>i?d:-d},{x:0,duration:.95,repeat:1,yoyo:true,repeatDelay:.3})
    } else if (key === 'pinch') {
      tl.set(hands,{scale:.77,svgOrigin:'84 28'}).to(hands,{y:-9,duration:.6}).to(hands,{y:9,duration:1}).to(hands,{y:0,duration:.5})
    } else if (key === 'select' || key === 'open') {
      tl.set(hands[1],{opacity:0}).to(hands[0],{x:6,duration:.72}).to(hands[0],{opacity:0,duration:.2})
        .to(hands[1],{opacity:1,duration:.2},'<').to(hands[1],{opacity:0,duration:.22,delay:.92})
        .to(hands[0],{opacity:1,duration:.2},'<')
    } else {
      const group = this.demo.querySelector('.dust')
      tl.set(hands,{svgOrigin:'78 28'}).fromTo(hands,{scale:.91},{scale:1,duration:.8,repeat:1,yoyo:true})
      if (sparks) tl.fromTo(group,{svgOrigin:'78 28',scale:key==='gather'?1:.2,opacity:1},
        {scale:key === 'gather' ? .2 : 1,opacity:.15,duration:1.55},0)
    }
    this.timer = window.setTimeout(()=>this.move(1), manual ? 15000 : 7400)
  }
}
