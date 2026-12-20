import { mini } from '../i18n'
import type { artwork } from './portrait'

export function format() {
  if (
    typeof MediaRecorder === 'undefined' ||
    !MediaRecorder.isTypeSupported ||
    !('captureStream' in HTMLCanvasElement.prototype)
  )
    return ''
  return (
    [
      'video/mp4;codecs=avc1.42001f,mp4a.40.2',
      'video/mp4;codecs=avc1.42001f',
      'video/mp4',
      ...(mini ? [] : ['video/webm;codecs=vp8,opus', 'video/webm']),
    ].find((v) => MediaRecorder.isTypeSupported(v)) || ''
  )
}
// A small original bell score goes only into the export. No microphone.
function chimes(ctx: AudioContext, bus: AudioNode) {
  const start = ctx.currentTime + 0.08
  const melody = [76, 79, 83, 86, 83, 79, 74, 78, 81, 86, 88, 86, 79, 83, 88, 91, 90, 86, 83, 81, 79, 74, 79]
  melody.forEach((key, i) => {
    const t = start + i * 0.5
    for (const offset of i % 4 === 0 ? [0, -12, -24] : [0]) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.frequency.value = 440 * 2 ** ((key + offset - 69) / 12)
      gain.gain.setValueAtTime(0.00001, t)
      gain.gain.exponentialRampToValueAtTime(offset ? 0.08 : 0.135, t + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.00001, t + Math.min(2.25, 11.85 - i * 0.5))
      osc.connect(gain)
      gain.connect(bus)
      osc.start(t)
      osc.stop(t + 2.4)
    }
  })
}
export async function animate(
  canvas: HTMLCanvasElement,
  art: Awaited<ReturnType<typeof artwork>>,
  mime: string,
  signal: AbortSignal,
  progress: (t: number) => void,
) {
  let audio: AudioContext | undefined, rec: MediaRecorder | undefined, stream: MediaStream | undefined
  const chunks: Blob[] = []
  let frame = 0
  canvas.width = 720
  canvas.height = 960
  const c = canvas.getContext('2d')!
  art.draw(c, 0)
  try {
    if (mime) stream = canvas.captureStream()
    if (typeof AudioContext !== 'undefined') {
      try {
        audio = new AudioContext()
        void audio.resume().catch(() => {})
        if (stream) {
          const dest = audio.createMediaStreamDestination()
          stream.addTrack(dest.stream.getAudioTracks()[0])
          chimes(audio, dest)
        } else chimes(audio, audio.destination)
      } catch {
        /* Silent fallback */
      }
    }
    const file = await new Promise<Blob | undefined>((ok, no) => {
      const abort = () => no(Error('cancel'))
      if (signal.aborted) return abort()
      signal.addEventListener('abort', abort, { once: true })
      if (stream) {
        rec = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: 2600000,
          audioBitsPerSecond: 96000,
        })
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data)
        }
        rec.onerror = () => no(Error('codec'))
        rec.onstop = () =>
          chunks.length ? ok(new Blob(chunks, { type: mime.split(';')[0] })) : no(Error('codec'))
        rec.start()
      }
      const start = performance.now()
      let last = -1
      function tick(now: number) {
        try {
          const t = Math.max(0, (now - start) * 0.001)
          const index = Math.floor(t * 24)
          if (index !== last) {
            art.draw(c, Math.min(12, t))
            progress(t)
            last = index
          }
          if (t < 12) frame = requestAnimationFrame(tick)
          else if (rec) rec.stop()
          else ok(undefined)
        } catch (e) {
          no(e)
        }
      }
      frame = requestAnimationFrame(tick)
    })
    return file
  } finally {
    cancelAnimationFrame(frame)
    if (rec?.state === 'recording') rec.stop()
    stream?.getTracks().forEach((track) => track.stop())
    if (audio) void audio.close().catch(() => {})
  }
}
