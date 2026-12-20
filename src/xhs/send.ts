import { show, type Menu } from '../send/panel'
import type { Settings } from '../studio/store'
import { clientVersion } from './platform'
import { locale } from '../i18n'

type Tool = {
  share?: (args: { type: 'image'; image_resource: string }) => Promise<unknown>
  postNote?: (args: {
    pageType: 'video_publish' | 'photo_publish'
    mediaInfo: { image_resources?: { url: string }[]; video_resources?: { video_url: string } }
  }) => Promise<unknown>
  saveImageToPhotosAlbum?: (args: { filePath: string }) => Promise<unknown>
  saveMediaToPhotosAlbum?: (args: {
    items: { type: 'image' | 'video'; filePath: string }[]
  }) => Promise<{ results: { errCode: number }[] }>
  writeTempFile?: (args: { data: string }) => Promise<{ filePath: string }>
}
const text = (zh: string, en: string) => (locale === 'en' ? en : zh)
function dataURL(blob: Blob) {
  return new Promise<string>((ok, no) => {
    const reader = new FileReader()
    reader.onload = () => ok(String(reader.result))
    reader.onerror = no
    reader.readAsDataURL(blob)
  })
}
function media(ui: Menu, file: Blob) {
  const api = (window as Window & { xhs?: { miniTool?: Tool } }).xhs?.miniTool
  const video = file.type === 'video/mp4'
  const version = clientVersion()
  const saved = text('已保存到相册，可从相册发给好友', 'Saved. Send it from your album.')
  let pending = false
  const once = async (action: () => Promise<void>) => {
    if (pending) return
    pending = true
    try {
      await action()
    } catch {
      if (ui.active())
        ui.note(
          text(
            '操作未完成，请检查相册权限或换用其他方式。',
            'Not completed. Check permissions or try another option.',
          ),
        )
    } finally {
      pending = false
    }
  }
  // Native temp files are scoped to a single user-initiated handoff.
  const ref = async () => {
    const data = await dataURL(file)
    if (!ui.active()) throw Error()
    if (version >= 9460 && api?.writeTempFile && file.size > 180000) {
      const { filePath } = await api.writeTempFile({ data })
      if (!ui.active() || !filePath) throw Error()
      return filePath
    }
    return data
  }
  const modern = version >= 9560 && typeof api?.saveMediaToPhotosAlbum === 'function'
  const save = modern || (!video && api?.saveImageToPhotosAlbum)
  const direct = !video && version >= 9530 && !!api?.share
  if (direct) {
    ui.button(
      text('发给好友', 'Send to friends'),
      () =>
        once(async () => {
          const panel = document.getElementById('send-panel')!
          panel.classList.add('clean')
          try {
            const image_resource = ui.canvas.toDataURL('image/png')
            await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
            if (ui.active()) await api!.share!({ type: 'image', image_resource })
          } finally {
            panel.classList.remove('clean')
          }
        }),
      true,
    )
  }
  if (save)
    ui.button(
      text('保存到相册', 'Save to album'),
      () =>
        once(async () => {
          const filePath = await ref()
          if (!ui.active()) return
          if (modern) {
            const result = await api!.saveMediaToPhotosAlbum!({
              items: [{ type: video ? 'video' : 'image', filePath }],
            })
            if (result.results?.[0]?.errCode !== 0) throw Error()
          } else await api!.saveImageToPhotosAlbum!({ filePath })
          if (ui.active()) ui.note(saved)
        }),
      !direct,
    )
  if (api?.postNote) {
    const post = ui.button(text('发笔记', 'New post'), () =>
      once(async () => {
        const url = await ref()
        if (!ui.active()) return
        await api.postNote!(
          video
            ? { pageType: 'video_publish', mediaInfo: { video_resources: { video_url: url } } }
            : { pageType: 'photo_publish', mediaInfo: { image_resources: [{ url }] } },
        )
      }),
    )
    post.className = 'secondary'
    const header = ui.main.parentElement!.querySelector('header')!
    header.insertBefore(post, header.lastElementChild)
  }
  if (!save)
    ui.note(
      video
        ? text(
            '当前环境无法直接保存视频，可全屏播放后录屏。',
            'Use screen recording to save in this environment.',
          )
        : text(
            '点贺卡放大后截图，或在新版小红书中保存。',
            'View full screen for a screenshot, or save in the app.',
          ),
    )
}
export const send = (data: Settings, close: () => void) => show(data, { media }, close)
