import { unpack } from '../studio/archive'

// Decode each block separately so a large video never needs one giant atob string.
export async function readPage() {
  const parts: Blob[] = []
  for (const block of document.querySelectorAll('script[data-gift-part]')) {
    const binary = atob(block.textContent || '')
    const data = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
    parts.push(new Blob([data]))
    block.remove()
  }
  return unpack(new File(parts, 'gift.zip'))
}
