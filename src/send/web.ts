import { show, type Menu } from './panel'
import { assets, paths, type Settings } from '../studio/store'
import { say } from './copy'
import { tr, locale } from '../i18n'
import { makeLink, available } from './links'
import { chatLimit } from './address'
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
function links(data: Settings) {
  let local = '',
    short = ''
  let building: Promise<File> | undefined
  const withFiles = paths(data).some((path) => assets.has(path))
  const prepareFile = async () => {
    const { archive } = await import('../studio/archive')
    const zip = await archive(data, true)
    return new File([zip], 'Christmas-Gift.zip', { type: 'application/zip' })
  }
  return (ui: Menu) => {
    const { main, signal, active, note, button, data } = ui
    const row = main.parentElement!.querySelector('footer')!
    const about = (text: string) => {
      const p = document.createElement('div')
      p.className = 'about'
      p.textContent = text
      main.append(p)
    }
    const inbox = location.origin + location.pathname + '?lang=' + encodeURIComponent(locale) + '&gift=file'
    function copy(url: string, label: string, primary: boolean) {
      button(
        label,
        async () => {
          try {
            await navigator.clipboard.writeText(url)
            if (active()) note(say('done'))
          } catch {
            if (!active()) return
            const field = main.querySelector('textarea') || document.createElement('textarea')
            field.setAttribute('aria-label', label)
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
        primary,
      )
    }
    function preview(href: string, label: string) {
      const a = document.createElement('a')
      a.href = href
      a.target = '_blank'
      a.rel = 'noreferrer noopener'
      a.textContent = label
      main.append(a)
    }
    const fileMode = async () => {
      main.textContent = row.textContent = ''
      const emblem = document.createElement('div')
      emblem.className = 'parcel'
      emblem.innerHTML =
        '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="17" width="36" height="8" rx="2"/><path d="M9 25v16h30V25M21 17v24m6-24v24M24 16C8-9 3 18 24 16c21 2 16-25 0 0Z"/></svg>'
      main.append(emblem)
      about(say('long'))
      preview(inbox, say('inbox'))
      note(say('filePrivacy'))
      if ((await available()) && active()) {
        about(say('upload'))
        button(say('cloud'), () => create(true), true)
      }
      if (!active()) return
      const getFile = () =>
        (building ??= prepareFile().catch((error) => {
          building = undefined
          throw error
        }))
      const download = button(
        say('file'),
        async () => {
          note(say('making'))
          const f = await getFile()
          if (f && active() && download.isConnected) {
            save(f, f.name)
            note(say('fileReady'))
          }
        },
        !row.children.length,
      )
      copy(inbox, say('copyInbox'), false)
      if (navigator.share && navigator.canShare) {
        // Generate the file before showing the share button to preserve native user activation.
        const f = await getFile().catch(() => null)
        if (!f || !active() || !download.isConnected) return
        const payload = { files: [f], text: say('choose') + ' ' + inbox }
        if (navigator.canShare(payload)) {
          const direct = button(
            say('shareFile'),
            () => navigator.share(payload),
            download.classList.contains('primary'),
          )
          download.classList.remove('primary')
          row.insertBefore(direct, download)
        }
      }
    }
    const create = async (cloud: boolean) => {
      note(say('making'))
      row.querySelectorAll('button').forEach((b) => (b.disabled = true))
      try {
        if (!cloud && withFiles) return await fileMode()
        const url = (cloud ? short : local) || (await makeLink(data, cloud, signal))
        if (!active()) return
        if (cloud) short = url
        else local = url
        if (!cloud && url.length > chatLimit) return await fileMode()
        main.textContent = row.textContent = ''
        const qr = document.createElement('canvas')
        qr.className = 'qr'
        try {
          await QRCode.toCanvas(qr, url, {
            width: 880,
            margin: 5,
            errorCorrectionLevel: 'M',
            color: { dark: '#071124', light: '#fff8e8' },
          })
          if (!active()) return
          main.append(qr)
        } catch {
          if (!active()) return
        }
        preview(url, say('view'))
        note(cloud ? say('expires') : say('localInfo'))
        if (navigator.share) button(say('share'), () => navigator.share({ title: tr('圣诞星尘'), url }), true)
        copy(url, say('copy'), !navigator.share)
        if (qr.isConnected)
          button(say('qr'), () =>
            qr.toBlob((file) => {
              if (file) save(file, 'Christmas-QR.png')
            }),
          )
      } catch (e) {
        if (!active()) return
        row.querySelectorAll('button').forEach((b) => (b.disabled = false))
        if (!cloud && (e as Error).message === 'size') {
          try {
            await fileMode()
          } catch {
            if (active()) note(say('fail'))
          }
          return
        }
        note((e as Error).message === 'size' ? say('large') : say('fail'))
      }
    }
    void create(!!short)
  }
}
export const send = (data: Settings, close: () => void) => show(data, { media, link: links(data) }, close)
