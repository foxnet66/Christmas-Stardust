import { locale, tr } from '../i18n'
import { archive } from '../studio/archive'
import type { Settings } from '../studio/store'
import { say } from './copy'

export async function standalone(data: Settings) {
  const res = await fetch('./gift-player-v1.json', { mode: 'same-origin', redirect: 'error' })
  if (!res.ok) throw Error('player')
  const { js, css } = await res.json()
  if (typeof js !== 'string' || typeof css !== 'string') throw Error('player')
  const file = await archive(data, 'standalone')
  // Include user-authored text and media exclusively as inert base64. No sender
  // URL, account, file path, externally hosted code or network access is needed.
  const parts: BlobPart[] = [
    `<!doctype html><html lang="${locale}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob: data:; connect-src blob:; base-uri 'none'; form-action 'none'">
<title>${tr('圣诞星尘')}</title>
<style>html,body{margin:0;background:#020510;color:#ffe8a3}${css.replace(/<\/style/gi, '<\\/style')}</style></head>
<body><canvas id="stage"></canvas><div id="controls" role="group"></div><div id="notice" role="status" aria-live="polite"></div>
<noscript><p style="position:fixed;inset:35% 10%;text-align:center">${say('openBrowser')}</p></noscript>`,
  ]
  for (let i = 0; i < file.size; i += 393216) {
    const bytes = new Uint8Array(await file.slice(i, i + 393216).arrayBuffer())
    let block = ''
    for (let k = 0; k < bytes.length; k += 16384)
      block += String.fromCharCode(...bytes.subarray(k, k + 16384))
    parts.push(
      new Blob(['<script type="application/octet-stream" data-gift-part>', btoa(block), '</script>']),
    )
  }
  parts.push('<script>', js.replace(/<\/script/gi, '<\\/script'), '</script></body></html>')
  return new File(parts, 'Christmas-Stardust.html', { type: 'text/html' })
}
