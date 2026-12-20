import { show, type Menu } from './panel'
import type { Settings } from '../studio/store'
import { say } from './copy'
import { tr } from '../i18n'
import { makeLink, available } from './links'
import QRCode from 'qrcode'
function save(file: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function media(ui: Menu, blob: Blob) {
  const video = blob.type.startsWith('video/')
  const name = 'Christmas-Stardust.' + (video ? (blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg')
  const file = new File([blob], name, { type: blob.type })
  const payload = { files: [file], title: tr('圣诞星尘') }
  const can = !!navigator.share && navigator.canShare?.(payload)
  if (can) ui.button(say('share'), () => navigator.share(payload), true)
  ui.button(say(video ? 'movie' : 'save'), () => save(blob, name), !can)
}

// Keep links only for this visit to the send panel. Changing tabs never uploads twice.
function links() {
  let local = '',
    short = ''
  return (ui: Menu) => {
    const { main, signal, active, note, button, data } = ui
    const row = main.parentElement!.querySelector('footer')!
    const about = (text: string) => {
      const p = document.createElement('div')
      p.className = 'about'
      p.textContent = text
      main.append(p)
    }
    const create = async (cloud: boolean) => {
      note(say('making'))
      row.querySelectorAll('button').forEach((b) => (b.disabled = true))
      try {
        const url = (cloud ? short : local) || (await makeLink(data, cloud, signal))
        if (!active()) return
        if (cloud) short = url
        else local = url
        const small = url.length <= 1250
        const qr = document.createElement('canvas')
        qr.className = 'qr'
        if (small) {
          await QRCode.toCanvas(qr, url, {
            width: 880,
            margin: 5,
            errorCorrectionLevel: 'M',
            color: { dark: '#071124', light: '#fff8e8' },
          })
          if (!active()) return
        }
        main.textContent = row.textContent = ''
        if (small) main.append(qr)
        else about(say('long'))
        const preview = document.createElement('a')
        preview.textContent = say('view')
        preview.href = url
        preview.rel = 'noreferrer noopener'
        preview.target = '_blank'
        main.append(preview)
        note(cloud ? say('expires') : say('localInfo'))
        if (navigator.share) button(say('share'), () => navigator.share({ title: tr('圣诞星尘'), url }), true)
        button(
          say('copy'),
          async () => {
            try {
              await navigator.clipboard.writeText(url)
              if (active()) note(say('done'))
            } catch {
              if (!active()) return
              const field = main.querySelector('textarea') || document.createElement('textarea')
              field.setAttribute('aria-label', say('copy'))
              field.readOnly = true
              field.value = url
              field.rows = 2
              field.onclick = () => field.select()
              main.append(field)
              field.focus()
              field.select()
              note(say('manual'))
            }
          },
          !navigator.share,
        )
        if (small)
          button(say('qr'), () =>
            qr.toBlob((file) => {
              if (file) save(file, 'Christmas-QR.png')
            }),
          )
        if (!cloud && !small) void offer()
      } catch (e) {
        if (!active()) return
        row.querySelectorAll('button').forEach((b) => (b.disabled = false))
        note((e as Error).message === 'size' ? say('large') : say('fail'))
        if (!cloud) void offer()
      }
    }
    const offer = async () => {
      if (!(await available()) || !active()) return
      about(say('upload'))
      const b = button(say('cloud'), () => create(true), true)
      row.querySelectorAll('button').forEach((el) => {
        if (el !== b) el.classList.remove('primary')
      })
      row.prepend(b)
    }
    void create(!!short)
  }
}
export const send = (data: Settings, close: () => void) => show(data, { media, link: links() }, close)
