import { tr, locale } from '../i18n'
import { inspectImports, removeImports } from './localPhotos'
import './cleanup.css'

export async function showCleanup() {
  document.documentElement.lang = locale
  document.title = tr('管理本机照片 · 圣诞星尘')
  const main = document.createElement('main')
  main.id = 'local-photos'
  main.innerHTML = `<section>
    <svg viewBox="0 0 100 48" aria-hidden="true" fill="currentColor">
      <path d="M50 1Q52 23 69 24Q52 25 50 47Q48 25 31 24Q48 23 50 1"/>
      <path d="M24 9Q25 17 31 18Q25 19 24 27Q23 19 17 18Q23 17 24 9M78 22Q79 30 85 31Q79 32 78 40Q77 32 71 31Q77 30 78 22"/>
    </svg>
    <h1>${tr('本机导入的照片')}</h1>
    <p role="status">${tr('正在检查此浏览器的相册…')}</p>
    <button type="button" hidden>${tr('确认清空导入照片')}</button>
    <a href="./?lang=${locale}">${tr('返回圣诞树')}</a>
  </section>`
  document.body.replaceChildren(main)
  const message = main.querySelector('p')!
  const button = main.querySelector('button')!
  try {
    const plan = await inspectImports()
    if (!plan.count) {
      message.textContent = tr('此浏览器没有已保存的导入照片。请确认你使用的是导入照片时的设备、浏览器和网址。')
      return
    }
    message.textContent = tr('将从此浏览器移除 {n} 张导入照片及对应的回忆文案，无法撤销。设备相册里的原图、示例照片、礼物、音乐和祝福均会保留。', plan.count)
    button.hidden = false
    button.onclick = async () => {
      if (button.disabled) return
      button.disabled = true
      message.textContent = tr('正在清空…')
      try {
        await removeImports(plan)
        message.textContent = tr('已从此浏览器清空 {n} 张导入照片。请刷新其他已打开的圣诞树页面。', plan.count)
      } catch {
        message.textContent = tr('未能清空，可能是相册已变更或浏览器限制了存储。请刷新后重试。')
      }
      button.hidden = true
    }
  } catch {
    message.textContent = tr('无法核对本机相册，没有删除任何照片。请检查浏览器存储权限并刷新重试。')
  }
}
