import { clamp } from '../utils/math'

// Source coordinates use the same top-left origin as the editor's focal-point control.
export function photoCrop(aspect: number, x = 0.5, y = 0.38, style = 0) {
  const source = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const ratio = clamp(source, 0.56, style === 1 ? 1.62 : 1.88)
  const horizontal = Number.isFinite(x) ? clamp(x) : 0.5
  const vertical = Number.isFinite(y) ? clamp(y) : 0.38
  // Keep the original field of view at the default focus. A deliberate
  // reframing permits a modest crop on both axes, never a stretch.
  const offset = Math.max(Math.abs(0.5 - horizontal), Math.abs(0.38 - vertical))
  const margin = 1 - 0.17 * clamp((offset - 0.02) / 0.35)
  const width = margin * Math.min(1, ratio / source)
  const height = margin * Math.min(1, source / ratio)
  const left = clamp(horizontal - width * 0.5, 0, 1 - width)
  // Preserve extra headroom at the key stone of the arched mount.
  const top = clamp(vertical - height * (style === 1 ? 0.44 : 0.38), 0, 1 - height)
  return { ratio, left, top, width, height }
}
