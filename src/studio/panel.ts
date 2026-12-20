import { say } from '../send/copy'
import { tr, sample, wish, locale } from '../i18n'
import type { StudioActions } from './index'
import { photoCrop } from '../keepsakes/crop'
import { archive, configuration, download, photoFile, unpack } from './archive'
import {
  assets,
  attach,
  defaults,
  filename,
  giftTypes,
  mime,
  paths,
  persist,
  ref,
  releaseUrl,
  sessionOnly,
  type Settings,
} from './store'
import './panel.css'

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const el = document.createElement(tag)
  el.className = cls
  if (text) el.textContent = text
  return el
}
const div = (cls = '') => node('div', cls)
function button(text: string, on: () => void, cls = '') {
  const el = node('button', cls, text)
  el.type = 'button'
  el.onclick = on
  return el
}
function chooser(label: string, accept: string, cb: (files: File[]) => void, multiple = false, cls = '') {
  const input = node('input')
  input.hidden = true
  input.type = 'file'
  input.multiple = multiple
  input.accept = accept
  input.onchange = () => {
    if (input.files?.length) cb(Array.from(input.files))
    input.value = ''
  }
  const btn = button(label, () => input.click(), cls)
  btn.append(input)
  input.onclick = (e) => e.stopPropagation()
  return btn
}
function field(
  caption: string,
  value: string,
  update: (s: string) => void,
  limit = 120,
  rows = 0,
  hint = '',
) {
  const l = node('label', 'sd-field', caption)
  const el = rows ? node('textarea') : node('input')
  if (el instanceof HTMLTextAreaElement) el.rows = rows
  el.value = value
  el.autocomplete = 'off'
  el.spellcheck = false
  el.placeholder = hint
  el.maxLength = limit
  el.oninput = () => update(el.value)
  l.append(el)
  return l
}
const digits = (i: number) => String(i + 1).padStart(2, '0')
const photoAccept = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif,image/bmp'
// A redraw can detach the old player before its asynchronous pause event
// fires. Restore the soundtrack synchronously and ignore stale events.
let preview: HTMLMediaElement | undefined
function previewState(player: HTMLMediaElement, playing: boolean) {
  if (playing ? preview === player : preview !== player) return
  preview = playing ? player : undefined
  document.dispatchEvent(new CustomEvent('stardust:media', { detail: playing }))
}
function stopMedia(root: HTMLElement) {
  for (const player of root.querySelectorAll('audio,video')) {
    if (player instanceof HTMLMediaElement) {
      player.onplaying = player.onpause = player.onended = player.onerror = null
      previewState(player, false)
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
  }
}

export function show(data: Settings, actions: StudioActions) {
  if (document.getElementById('stardust-studio')) return
  const tabs = [tr('时光相框'), tr('惊喜礼盒'), tr('祝福与音乐'), tr('备份')]
  const styleNames = [tr('经典拍立得'), tr('香槟金拱门'), tr('欧式雕花黄铜'), tr('悬浮水晶'), tr('酒红丝绒')]
  const styles = ['#f4e8d5', '#f0cb86', '#b08144', '#add9ef', '#932940']
  const designs = [tr('酒红帽盒'), tr('星空八角盒'), tr('复古宝箱'), tr('香槟金礼盒'), tr('火漆信封')]
  const shades = ['#81243a', '#1b3660', '#215348', '#b29155', '#d2c5a3']
  const giftNames = [
    tr('奶茶兑换券'),
    tr('晚餐邀请'),
    tr('旅行邀请'),
    tr('电影约会券'),
    tr('一封长信'),
    tr('专属语音'),
    tr('珍藏视频'),
    tr('自定义愿望券'),
  ]
  const overlay = node('dialog')
  overlay.id = 'stardust-studio'
  overlay.setAttribute('aria-label', tr('个性化设置'))
  const initial = new Set(assets.keys())
  let draft = structuredClone(data)
  let tab = 0,
    photo = 0,
    gift = 0,
    busy = false,
    edited = false,
    dismissed = false
  const head = node('header'),
    title = div(),
    tabsBar = node('nav'),
    content = div('sd-body'),
    foot = node('footer')
  const note = node('p', 'sd-note', tr('仅存此浏览器'))
  note.setAttribute('role', 'status')
  const active = () => draft.photos[photo]
  const keep = (s: Settings, preferOriginal: boolean) => {
    const used = new Set(paths(s))
    for (const url of assets.keys()) {
      if (!used.has(url) && (!preferOriginal || !initial.has(url))) releaseUrl(url)
    }
  }
  function message(s = '') {
    note.textContent = s || (edited ? tr('修改尚未保存') : tr('仅存此浏览器'))
  }
  function change() {
    edited = true
    message()
  }
  function close() {
    dismissed = true
    stopMedia(content)
    overlay.close()
    overlay.remove()
  }
  function cancel() {
    if (busy) return
    const done = () => {
      close()
      keep(data, true)
      actions.cancel()
    }
    if (edited) ask(tr('放弃这次修改？'), tr('放弃修改'), done)
    else done()
  }
  function ask(question: string, action: string, on: () => void) {
    if (overlay.querySelector('.sd-query')) return
    const q = div('sd-query')
    const box = div()
    const back = button(tr('继续编辑'), () => dismiss())
    const dismiss = () => {
      q.remove()
      for (const el of [head, tabsBar, content, foot]) el.inert = false
    }
    for (const el of [head, tabsBar, content, foot]) el.inert = true
    box.append(
      node('p', '', question),
      back,
      button(
        action,
        () => {
          dismiss()
          on()
        },
        'sd-gold',
      ),
    )
    q.append(box)
    q.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismiss()
      }
    }
    overlay.append(q)
    back.focus()
  }
  function lock(value: boolean) {
    busy = value
    overlay.setAttribute('aria-busy', String(value))
    if (!overlay.querySelector('.sd-query')) for (const el of [head, tabsBar, content, foot]) el.inert = value
  }
  async function work(label: string, run: () => Promise<void>) {
    if (busy) return
    lock(true)
    message(label)
    try {
      await run()
    } catch (err) {
      if (!dismissed) message(err instanceof Error ? err.message : tr('操作未完成，请重试'))
    } finally {
      lock(false)
    }
  }
  const finish = (finale: boolean, send = false) =>
    work(tr('正在保存…'), async () => {
      for (const [i, g] of draft.gifts.entries()) {
        if ((g.type === 'audio' || g.type === 'video') && !g.src) {
          gift = i
          switchTab(1)
          message(tr('礼物 {n} 需要媒体文件', i + 1))
          return
        }
      }
      const preview = () => {
        close()
        actions.preview(draft, finale, send)
        keep(draft, false)
      }
      try {
        await persist(draft)
      } catch {
        lock(false)
        message(tr('保存失败，请先导出备份'))
        ask(
          tr('此浏览器无法保存，可能存储空间不足。仅在本页预览？刷新后修改会丢失。'),
          tr('临时预览'),
          () => {
            sessionOnly(draft)
            preview()
          },
        )
        return
      }
      preview()
    })
  title.append(node('span', 'sd-tag', 'CHRISTMAS STARDUST'), node('h2', '', tr('个性化设置')))
  const exit = button('×', cancel, 'sd-x')
  exit.setAttribute('aria-label', tr('取消编辑'))
  head.append(title, exit)
  const choices = tabs.map((s, i) => button(s, () => switchTab(i)))
  tabsBar.append(...choices)
  foot.append(
    note,
    button(tr('保存并看彩蛋'), () => void finish(true)),
    button(tr('保存并预览'), () => void finish(false)),
    button(say('saveSend'), () => void finish(false, true), 'sd-gold'),
  )
  overlay.append(head, tabsBar, content, foot)
  overlay.oncancel = (e) => {
    e.preventDefault()
    cancel()
  }
  overlay.onkeydown = (e) => {
    e.stopPropagation()
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault()
      cancel()
    }
  }
  overlay.onpointerdown = (e) => e.stopPropagation()
  overlay.onpointermove = (e) => e.stopPropagation()
  overlay.onwheel = (e) => e.stopPropagation()
  overlay.oninput = change
  document.body.append(overlay)
  function switchTab(i: number) {
    tab = i
    message()
    redraw()
    content.scrollTop = 0
  }
  function redraw() {
    stopMedia(content)
    keep(draft, true)
    choices.forEach((btn, i) => btn.setAttribute('aria-pressed', String(tab === i)))
    content.replaceChildren()
    ;[photos, gifts, words, backup][tab]()
  }
  function mutate() {
    change()
    redraw()
  }
  const addPhotos = (replace = false) =>
    chooser(
      replace ? tr('更换照片') : tr('＋ 添加照片'),
      photoAccept,
      (files) =>
        void work(tr('正在读取照片…'), async () => {
          const old = draft.photos.length
          let count = 0
          for (const file of files) {
            message(tr('载入照片 ') + (count + 1) + ' / ' + files.length)
            try {
              const image = await photoFile(file)
              if (replace && active()) Object.assign(active(), image, { id: ref() })
              else
                draft.photos.push({
                  ...image,
                  id: ref(),
                  title: file.name.replace(/\.[^.]*$/, ''),
                  style: draft.photos.length % 5,
                  date: '',
                  place: '',
                  text: '',
                })
              ++count
            } catch {
              /* Continue a mixed upload if a single photo cannot be decoded. */
            }
          }
          if (count) {
            if (!replace) photo = old
            mutate()
          }
          if (count < files.length) message(tr('无法读取 {n} 张，请使用 JPEG 或 PNG', files.length - count))
          else message(tr('已载入 {n} 张照片', count))
        }),
      !replace,
      replace ? 'sd-link' : 'sd-add',
    )
  function photos() {
    const list = draft.photos
    if (!list.length) {
      const empty = div('sd-empty')
      empty.append(
        node('h3', '', tr('把回忆挂上树梢')),
        node('p', '', tr('从相册选择一张或多张照片，随时调整顺序和相框。')),
        addPhotos(),
      )
      content.append(empty)
      return
    }
    photo = Math.min(Math.max(photo, 0), list.length - 1)
    const p = active(),
      strip = div('sd-strip'),
      row = div('sd-rail')
    list.forEach((item, i) => {
      const b = button('', () => {
        photo = i
        redraw()
      })
      const img = node('img')
      img.alt = sample(item).title || tr('照片 ') + digits(i)
      img.loading = 'lazy'
      img.src = item.src
      b.setAttribute('aria-pressed', String(i === photo))
      b.append(img, node('small', '', digits(i)))
      strip.append(b)
    })
    row.append(
      strip,
      addPhotos(),
      button(
        tr('清空'),
        () =>
          ask(tr('移除相册中的全部照片？原始文件不受影响，保存后生效。'), tr('清空相册'), () => {
            draft.photos = []
            photo = 0
            mutate()
          }),
        'sd-link sd-clear',
      ),
    )
    const columns = div('sd-split'),
      left = div('sd-focus'),
      right = div('sd-fields')
    content.append(row, columns)
    columns.append(left, right)
    const tray = div('sd-tray'),
      crop = div('sd-crop'),
      aim = div('sd-aim'),
      surface = div('sd-surface')
    const img = node('img')
    img.alt = sample(p).title || tr('照片')
    img.draggable = false
    surface.tabIndex = 0
    surface.setAttribute('role', 'group')
    surface.setAttribute('aria-label', tr('裁剪焦点，轻点、拖动或方向键调整'))
    const move = (delta: number) => {
      const j = photo + delta
      if (j < 0 || j >= list.length) return
      list.splice(j, 0, ...list.splice(photo, 1))
      photo = j
      mutate()
    }
    const reset = button(
      tr('重置焦点'),
      () => {
        p.x = 0.5
        p.y = 0.38
        position()
        change()
      },
      'sd-link',
    )
    const clear = button(
      tr('删除'),
      () => {
        list.splice(photo, 1)
        mutate()
      },
      'sd-link sd-danger',
    )
    const prior = button('←', () => move(-1), 'sd-move')
    prior.disabled = photo === 0
    prior.setAttribute('aria-label', tr('前移照片'))
    const next = button('→', () => move(1), 'sd-move')
    next.disabled = photo === list.length - 1
    next.setAttribute('aria-label', tr('后移照片'))
    const label = div('sd-inline')
    label.append(node('span', '', tr('轻点画面设置裁剪焦点')), reset)
    const controls = div('sd-inline')
    controls.append(
      prior,
      node('span', '', digits(photo) + ' / ' + list.length),
      next,
      addPhotos(true),
      clear,
    )
    left.append(tray, label, controls)
    tray.append(surface)
    surface.append(img, crop, aim)
    function position() {
      if (!img.naturalWidth) return
      const ratio = img.naturalWidth / img.naturalHeight
      const r = photoCrop(ratio, p.x, p.y, p.style)
      Object.assign(crop.style, {
        left: r.left * 100 + '%',
        top: r.top * 100 + '%',
        width: r.width * 100 + '%',
        height: r.height * 100 + '%',
        borderRadius:
          p.style === 1
            ? '50% 50% 4px 4px / ' +
              Math.min(48, r.ratio * 40) +
              '% ' +
              Math.min(48, r.ratio * 40) +
              '% 4px 4px'
            : '4px',
      })
      Object.assign(aim.style, { left: p.x * 100 + '%', top: p.y * 100 + '%' })
    }
    img.onload = position
    img.onerror = () => message(tr('照片无法加载，可更换或删除'))
    img.src = p.src
    const adjust = (x: number, y: number) => {
      p.x = Math.min(1, Math.max(0, x))
      p.y = Math.min(1, Math.max(0, y))
      position()
      change()
    }
    const point = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect()
      if (box.width > 0 && box.height > 0)
        adjust((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    }
    surface.onpointerdown = (e) => {
      if (e.button === 0) {
        surface.setPointerCapture(e.pointerId)
        point(e)
      }
    }
    surface.onpointermove = (e) => {
      if (surface.hasPointerCapture(e.pointerId)) point(e)
    }
    surface.onkeydown = (e) => {
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        adjust(
          p.x + (e.key === 'ArrowRight' ? 0.025 : e.key === 'ArrowLeft' ? -0.025 : 0),
          p.y + (e.key === 'ArrowDown' ? 0.025 : e.key === 'ArrowUp' ? -0.025 : 0),
        )
      }
    }
    const pair = div('sd-pair')
    pair.append(
      field(tr('拍摄日期'), p.date, (v) => (p.date = v), 32, 0, tr('年 / 月 / 日')),
      field(tr('地点'), sample(p).place, (v) => (p.place = v), 120, 0, tr('新加坡')),
    )
    const frames = div('sd-colors'),
      frameCaption = node('span', 'sd-label', tr('相框 · ') + styleNames[p.style])
    const buttons = styles.map((color, i) => {
      const b = button('', () => {
        p.style = i
        frameCaption.textContent = tr('相框 · ') + styleNames[i]
        buttons.forEach((o, j) => o.setAttribute('aria-pressed', String(j === i)))
        position()
        change()
      })
      b.style.setProperty('--metal', color)
      b.setAttribute('aria-label', styleNames[i])
      b.title = styleNames[i]
      b.setAttribute('aria-pressed', String(i === p.style))
      return b
    })
    frames.append(...buttons)
    right.append(
      field(tr('标题'), sample(p).title, (v) => (p.title = v)),
      pair,
      field(tr('回忆'), sample(p).text, (v) => (p.text = v), 5000, 3, tr('还记得那一天吗？')),
      frameCaption,
      frames,
    )
    const selected = strip.children[photo] as HTMLElement
    strip.scrollLeft = selected.offsetLeft - strip.clientWidth * 0.5 + selected.offsetWidth * 0.5
  }

  function fileRow(type: 'audio' | 'video', src: string, apply: (url: string) => void) {
    const wrap = div('sd-files')
    const controls = div('sd-inline')
    controls.append(
      chooser(
        type === 'audio' ? (src ? tr('更换音频') : tr('选择音频')) : src ? tr('更换视频') : tr('选择视频'),
        type + '/*',
        (files) => {
          try {
            const f = files[0]
            if (!(f.type || mime(f.name)).startsWith(type + '/')) throw Error(tr('不支持这种格式'))
            const url = attach(f, f.name)
            apply(url)
            mutate()
          } catch {
            message(type === 'audio' ? tr('请改用 MP3 或 M4A') : tr('请改用 MP4 或 WebM'))
          }
        },
      ),
    )
    if (src) {
      controls.append(
        node('span', 'sd-name', filename(src)),
        button(
          tr('移除'),
          () => {
            apply('')
            mutate()
          },
          'sd-link sd-danger',
        ),
      )
      const player = node(type)
      player.preload = 'metadata'
      player.controls = true
      player.disableRemotePlayback = true
      if (player instanceof HTMLVideoElement) player.playsInline = true
      player.onplaying = () => previewState(player, true)
      player.onpause = player.onended = () => previewState(player, false)
      player.onerror = () => {
        previewState(player, false)
        message(tr('浏览器无法播放这个文件，请换用其他格式'))
      }
      player.src = src
      wrap.append(controls, player)
    } else wrap.append(controls)
    return wrap
  }
  function gifts() {
    const row = div('sd-gifts'),
      form = div('sd-fields'),
      g = draft.gifts[gift]
    designs.forEach((name, i) => {
      const b = button('', () => {
        gift = i
        redraw()
      })
      b.append(node('i', '', ''), node('span', '', name))
      b.style.setProperty('--shade', shades[i])
      b.setAttribute('aria-pressed', String(i === gift))
      row.append(b)
    })
    const select = node('select')
    giftNames.forEach((name, i) => select.add(new Option(name, giftTypes[i])))
    select.value = g.type
    select.onchange = () => {
      const t = select.value as typeof g.type
      if (t !== g.type) g.src = ''
      g.type = t
      mutate()
    }
    const pair = div('sd-pair'),
      kind = node('label', 'sd-field', tr('礼物类型'))
    const selectBox = node('span', 'sd-select')
    const shown = node('span', '', giftNames[giftTypes.indexOf(g.type)])
    shown.setAttribute('aria-hidden', 'true')
    selectBox.append(shown, select)
    kind.append(selectBox)
    pair.append(
      kind,
      field(tr('卡片标题'), sample(g).title, (v) => (g.title = v)),
    )
    form.append(
      pair,
      field(
        g.type === 'letter' ? tr('信件正文') : tr('卡片文案'),
        sample(g).text,
        (v) => (g.text = v),
        100000,
        g.type === 'letter' ? 9 : 5,
      ),
    )
    if (g.type === 'audio' || g.type === 'video') form.append(fileRow(g.type, g.src, (v) => (g.src = v)))
    const detail = div('sd-inline')
    detail.append(node('span', '', draft.opened.includes(gift) ? tr('✦ 已开启') : tr('尚未开启')))
    if (draft.opened.length)
      detail.append(
        button(
          tr('重置五个礼盒的开启记录'),
          () => {
            draft.opened = []
            mutate()
          },
          'sd-link',
        ),
      )
    form.append(detail)
    content.append(row, form)
  }
  function words() {
    const form = div('sd-fields')
    form.append(
      field(tr('收礼人'), draft.name, (v) => (draft.name = v), 80, 0, tr('名字或昵称')),
      field(
        tr('星空中的祝福'),
        wish(draft.blessing),
        (v) => (draft.blessing = v),
        360,
        3,
        tr('致我爱的人。'),
      ),
      node('h3', '', tr('专属音乐')),
      node('p', '', tr('选择你们的歌，或保留原版配乐。进入观赏模式后，点音符开启播放。')),
      fileRow('audio', draft.music, (v) => (draft.music = v)),
    )
    content.append(form)
  }
  function backup() {
    const form = div('sd-fields')
    const buttons = div('sd-actions')
    buttons.append(
      button(
        tr('导出素材包'),
        () =>
          void work(tr('正在打包素材…'), async () => {
            download(await archive(draft), 'Christmas-Stardust.zip')
            message(tr('已生成完整备份'))
          }),
        'sd-gold',
      ),
      button(tr('导出配置'), () => {
        download(configuration(draft), 'stardust.json')
        message(tr('已导出配置'))
      }),
      chooser(
        tr('导入备份'),
        '.json,.zip,application/json,application/zip',
        (files) =>
          void work(tr('正在读取…'), async () => {
            const s = await unpack(files[0], draft)
            draft = s
            photo = gift = 0
            switchTab(0)
            change()
            message(tr('预览保存后生效，取消可还原'))
          }),
      ),
    )
    form.append(
      node('h3', '', tr('把这棵树带走')),
      node('p', '', tr('素材包包含照片原件、配乐、语音、视频与配置。请妥善保管，原件可能含拍摄地点等信息。')),
      buttons,
      node(
        'p',
        '',
        tr(
          '在另一台设备上打开设置，选择导入备份即可还原。单独导出的 JSON 只含文字与素材引用，适合在同一设备修改配置。新导入的礼物会恢复未开启状态。',
        ),
      ),
      node('h3', '', tr('只在本机保存')),
      node(
        'p',
        '',
        tr(
          '本地素材保存在当前浏览器的 IndexedDB 中，不会随网页链接发送。清理站点数据或结束隐私浏览可能导致资料丢失，请及时备份。',
        ),
      ),
      button(
        tr('管理本机导入的照片'),
        () => {
          if (edited) return message(tr('请先保存或取消当前修改，再管理本机照片'))
          location.assign('?manage=photos&lang=' + locale)
        },
        'sd-link',
      ),
      button(
        tr('恢复网站初始内容'),
        () =>
          ask(
            tr('恢复网站初始内容？保存后会移除当前相册、礼物与本地素材。'),
            tr('恢复初始内容'),
            () =>
              void work(tr('正在恢复…'), async () => {
                draft = await defaults()
                photo = gift = 0
                switchTab(0)
                change()
              }),
          ),
        'sd-link sd-danger',
      ),
    )
    content.append(form)
  }
  overlay.showModal()
  switchTab(0)
}
