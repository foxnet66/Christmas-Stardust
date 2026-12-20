import type { Settings } from '../studio/store'
import { tr } from '../i18n'
import { say } from './copy'
import { artwork } from './portrait'
import { animate, format } from './movie'
import './style.css'
export type Menu = {
  data: Settings
  signal: AbortSignal
  main: HTMLElement
  canvas: HTMLCanvasElement
  button: (label: string, fn: () => unknown, primary?: boolean) => HTMLButtonElement
  note: (s: string) => void
  refresh: () => void
  active: () => boolean
}
export type Destination = {
  media: (ui: Menu, file: Blob) => void
  link?: (ui: Menu) => void
}
export async function show(data: Settings, dest: Destination, close: () => void) {
  if (document.getElementById('send-panel')) return
  const last = document.activeElement
  const panel = document.createElement('div')
  panel.id = 'send-panel'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-label', say('send'))
  const card = document.createElement('section')
  panel.append(card)
  panel.addEventListener('pointerdown', (e) => e.stopPropagation())
  const el = <K extends keyof HTMLElementTagNameMap>(type: K, text = '', parent: HTMLElement = card) => {
    const node = document.createElement(type)
    node.textContent = text
    parent.append(node)
    return node
  }
  const head = el('header')
  el('h2', say('send'), head)
  const exit = el('button', '×', head)
  exit.setAttribute('aria-label', tr('关闭'))
  const tabs = el('nav'),
    main = el('main'),
    message = el('p'),
    actions = el('footer')
  message.setAttribute('role', 'status')
  document.body.append(panel)
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1200
  canvas.setAttribute('aria-label', say('card'))
  let tab = 'card',
    epoch = 0,
    active = new AbortController(),
    making = false,
    failed = false
  let still: Blob | undefined, movie: Blob | undefined
  let art: Awaited<ReturnType<typeof artwork>> | undefined
  const note = (s: string) => {
    message.textContent = s
  }
  function done() {
    if (!panel.isConnected) return
    active.abort()
    epoch++
    panel.remove()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('keydown', keys, true)
    close()
    if (last instanceof HTMLElement) last.focus()
  }
  function visibility() {
    if (document.hidden && making) render(tab)
  }
  function keys(e: KeyboardEvent) {
    e.stopImmediatePropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      if (making || panel.classList.contains('record') || panel.classList.contains('clean')) render(tab)
      else done()
    }
    if (e.key === 'Tab') {
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]),a,textarea'))
      if (
        (e.shiftKey && document.activeElement === nodes[0]) ||
        (!e.shiftKey && document.activeElement === nodes[nodes.length - 1])
      ) {
        e.preventDefault()
        nodes[e.shiftKey ? nodes.length - 1 : 0].focus()
      }
    }
  }
  window.addEventListener('keydown', keys, true)
  document.addEventListener('visibilitychange', visibility)
  exit.onclick = done
  panel.onclick = (e) => {
    if (panel.classList.contains('record') || panel.classList.contains('clean')) render(tab)
    else if (e.target === panel) done()
  }
  exit.focus()
  const ready = artwork(data)
    .then((result) => {
      art = result
    })
    .catch(() => {})
  const nav = dest.link ? (['card', 'video', 'tree'] as const) : (['card', 'video'] as const)
  for (const mode of nav) {
    const b = el('button', say(mode), tabs)
    b.dataset.tab = mode
    b.onclick = () => render(mode)
  }
  function render(mode: string) {
    tab = mode
    active.abort()
    active = new AbortController()
    const current = ++epoch
    const alive = () => current === epoch
    panel.classList.remove('record', 'clean')
    making = false
    for (const b of tabs.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(b.dataset.tab === mode))
    main.textContent = actions.textContent = ''
    head.querySelector('.secondary')?.remove()
    canvas.onclick = null
    canvas.removeAttribute('title')
    if (mode === 'card') {
      canvas.title = say('full')
      canvas.onclick = (e) => {
        e.stopPropagation()
        if (!alive()) return
        panel.classList.toggle('record')
      }
    }
    note('')
    const button = (text: string, fn: () => unknown, primary = false) => {
      const b = el('button', text, actions)
      if (primary) b.className = 'primary'
      b.onclick = async (e) => {
        e.stopPropagation()
        if (b.disabled || !alive()) return
        b.disabled = true
        try {
          await fn()
        } catch (e) {
          if (alive() && (e as Error)?.name !== 'AbortError') note(say('fail'))
        } finally {
          b.disabled = false
        }
      }
      return b
    }
    const ui: Menu = {
      main,
      button,
      note,
      canvas,
      signal: active.signal,
      data,
      active: alive,
      refresh: () => render(mode),
    }
    if (mode === 'tree' && dest.link) {
      dest.link(ui)
      return
    }
    main.append(canvas)
    note(say('making'))
    void ready
      .then(async () => {
        if (!alive()) return
        if (!art) {
          note(say('fail'))
          return
        }
        canvas.width = 900
        canvas.height = 1200
        art.draw(canvas.getContext('2d')!)
        const hint = art.truncated ? ' · ' + say('trim') : ''
        if (mode === 'card') {
          if (!still)
            still = await new Promise<Blob | undefined>((ok) =>
              canvas.toBlob((b) => ok(b || undefined), 'image/jpeg', 0.945),
            )
          if (!alive()) return
          if (!still) {
            note(say('fail'))
            return
          }
          note(say('cardInfo') + hint)
          dest.media(ui, still)
          return
        }
        const mime = failed ? '' : format()
        const run = async (record: boolean) => {
          actions.textContent = ''
          making = true
          if (!record) panel.classList.add('record')
          else button(say('cancel'), ui.refresh)
          try {
            const clip = await animate(canvas, art!, record ? mime : '', ui.signal, (t) => {
              if (alive() && record)
                note(say('making') + ' · ' + Math.min(100, Math.floor((t / 12) * 100)) + '%')
            })
            if (!alive()) return
            if (clip) movie = clip
          } catch {
            if (alive()) failed = true
          } finally {
            if (alive()) ui.refresh()
          }
        }
        note((mime || movie ? say('movieInfo') : say('noCodec')) + hint)
        if (movie) dest.media(ui, movie)
        else if (mime) button(say('start'), () => run(true), true)
        button(mime || movie ? tr('查看祝福') : say('record'), () => run(false))
      })
      .catch(() => {
        if (alive()) note(say('fail'))
      })
  }
  render('card')
}
