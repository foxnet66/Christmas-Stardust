import { tr } from '../i18n'
import type { Settings } from './store'
export { loadSettings, markOpened, releaseSettings, type Settings, type Gift, type Photo } from './store'

export type StudioActions = {
  cancel: () => void
  preview: (data: Settings, finale: boolean, send?: boolean) => void
  toast: (msg: string) => void
}
export function openEditor(data: Settings, actions: StudioActions) {
  void import('./panel')
    .then(({ show }) => show(data, actions))
    .catch(() => {
      actions.cancel()
      actions.toast(tr('编辑器未能载入，请重试'))
    })
}
