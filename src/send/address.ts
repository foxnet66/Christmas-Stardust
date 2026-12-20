// Only a presence marker is public. Neither a memory nor a decryption key goes into the query.
export function giftPage(url: Pick<Location, 'hash' | 'search'>) {
  return (
    ['1', 'file'].includes(new URLSearchParams(url.search).get('gift') || '') ||
    /^#(?:gift(?:=|%3d)|%23gift%3d)/i.test(url.hash)
  )
}

// Preserve every byte of the URL-safe payload. Some in-app browsers append a
// tracking query to the fragment, percent-escape it, or insert line wraps.
export function giftBody(input: string) {
  if (input.length > 200000) throw Error('invalid')
  let hash = input.trim()
  if (hash.includes('#')) hash = hash.slice(hash.indexOf('#'))
  hash = hash.split(/[?&]/, 1)[0]
  if (hash.includes('%')) hash = decodeURIComponent(hash)
  const token = hash
    .replace(/[\s\u200b\u2060\ufeff]/g, '')
    .match(/^#{1,2}gift=([A-Za-z0-9_.-]+)/)?.[1]
    .replace(/\.+$/, '')
  if (!token || token.length > 62000) throw Error('invalid')
  return token
}

export const chatLimit = 1250
