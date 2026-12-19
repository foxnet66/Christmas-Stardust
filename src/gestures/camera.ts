import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { Recognizer, type Feedback, type Hand } from './recognition'

type Status = 'off' | 'loading' | 'on'
export class HandInput {
  state: Status = 'off'
  private video: HTMLVideoElement
  private stream?: MediaStream
  private task?: HandLandmarker
  private worker?: Worker
  private readAt = -Infinity
  private frameHandle?: number
  private deliveredAt = -Infinity
  private inferenceCost = 0
  private get options() {
    return this.mobile
      ? { minHandDetectionConfidence: 0.53, minHandPresenceConfidence: 0.52, minTrackingConfidence: 0.5 }
      : { minHandDetectionConfidence: 0.65, minHandPresenceConfidence: 0.62, minTrackingConfidence: 0.62 }
  }
  private previousVideo = -1
  private session = 0
  private pending = false
  private stopWorkerSetup?: () => void
  private tracker: Recognizer
  constructor(
    private feedback: Feedback,
    private status: (s: Status, text?: string) => void,
    private mobile = false,
    private previewVideo?: HTMLVideoElement,
  ) {
    this.video = previewVideo ?? document.createElement('video')
    this.tracker = new Recognizer(feedback, mobile)
    this.video.playsInline = this.video.muted = true
  }
  // Prefer the front camera's frame clock. Keep the render clock as a
  // watchdog on browsers that suspend callbacks for a hidden video element.
  private followFrames(session: number) {
    const v = this.video
    if (!this.mobile || !v.requestVideoFrameCallback) return
    const schedule = () => {
      try {
        this.frameHandle = v.requestVideoFrameCallback(now => {
          if (session !== this.session || this.state !== 'on') return
          this.deliveredAt = now
          this.readFrame(now)
          if (session === this.session) schedule()
        })
      } catch {
        this.frameHandle = undefined
      }
    }
    schedule()
  }

  private report(hands: Hand[], time: number, aspect: number) {
    // The model already gates detection, presence and tracking. On phones
    // accept either handedness; no action depends on which hand is left.
    const input = this.mobile ? hands.map(({ points }) => ({ points })) : hands
    if (Number.isFinite(aspect) && aspect > 0) this.tracker.update(input, time, aspect)
  }

  private bootWorker(base: string, session: number) {
    return new Promise<void>((resolve, reject) => {
      const w = new Worker(base + '/hand.worker.js')
      this.worker = w
      let started = false
      const fail = () => {
        if (session !== this.session || w !== this.worker) return
        clearTimeout(deadline)
        if (started) {
          void this.switchToLocal(w)
          return
        }
        w.terminate()
        this.worker = undefined
        reject()
      }
      const deadline = window.setTimeout(fail, 16000)
      this.stopWorkerSetup = () => {
        clearTimeout(deadline)
        reject()
      }
      w.onmessage = ({ data }) => {
        if (session !== this.session || w !== this.worker) return
        if (data.error) {
          fail()
          return
        }
        if (data.ready) {
          clearTimeout(deadline)
          started = true
          this.stopWorkerSetup = undefined
          resolve()
          return
        }
        this.pending = false
        if (data.hands)
          this.report(data.hands, data.time, data.aspect || this.video.videoWidth / this.video.videoHeight)
      }
      w.onerror = fail
      try {
        w.postMessage({ base, options: this.options })
      } catch {
        fail()
      }
    })
  }
  async toggle() {
    if (this.state !== 'off') {
      this.stop()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      this.status('off', '摄像头需要 HTTPS 或 localhost，仍可使用触控')
      return
    }
    const id = ++this.session
    this.state = 'loading'
    this.status('loading', '仅在本机识别手势')
    try {
      const portrait = this.mobile && window.innerHeight > window.innerWidth
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: portrait ? 480 : 640 },
          height: { ideal: portrait ? 640 : 480 },
          frameRate: { ideal: 24, max: 30 },
        },
      })
      if (id !== this.session) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = media
      if (this.mobile && !this.previewVideo) {
        this.video.setAttribute('aria-hidden', 'true')
        this.video.setAttribute('playsinline', '')
        this.video.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:.001;pointer-events:none'
        document.body.append(this.video)
      }
      this.video.srcObject = media
      if (this.previewVideo) this.status('loading')
      media.getVideoTracks()[0]?.addEventListener(
        'ended',
        () => {
          if (id === this.session) this.stop('摄像头已关闭')
        },
        { once: true },
      )
      await this.video.play()
      if (id !== this.session) return
      const base = new URL((import.meta.env?.BASE_URL ?? './') + 'vision', document.baseURI).href
      try {
        if (!('OffscreenCanvas' in window && 'createImageBitmap' in window)) throw new Error()
        await this.bootWorker(base, id)
      } catch {
        if (id !== this.session) return
        this.stopWorkerSetup = undefined
        await this.bootLocal(id, base)
      }
      if (id !== this.session) return
      this.state = 'on'
      this.followFrames(id)
      this.feedback.tracking?.('请将手移入画面')
      this.status('on', '只伸食指移动准星。金圈锁定礼盒后捏一下，礼盒飞近后松开再捏一次。')
    } catch (err) {
      if (id === this.session)
        this.stop(
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? '未授权摄像头，仍可拖动或双击'
            : '手势暂不可用，仍可拖动或双击',
        )
    }
  }
  private async bootLocal(id: number, base: string) {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const task = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base), {
      baseOptions: { modelAssetPath: base + '/hand_landmarker.task', delegate: 'CPU' },
      numHands: 2,
      runningMode: 'VIDEO',
      ...this.options,
    })
    if (id !== this.session) {
      task.close()
      return
    }
    this.task = task
  }

  private async switchToLocal(w: Worker) {
    if (this.worker !== w) return
    const id = this.session
    this.worker = undefined
    w.terminate()
    this.pending = true
    try {
      await this.bootLocal(id, new URL((import.meta.env?.BASE_URL ?? './') + 'vision', document.baseURI).href)
    } catch {
      if (this.session === id) this.stop('手势暂不可用，仍可拖动或双击')
    } finally {
      if (this.session === id) this.pending = false
    }
  }

  sample(now: number) {
    if (this.frameHandle !== undefined && now - this.deliveredAt < 135) return
    this.readFrame(now)
  }

  private readFrame(now: number) {
    const v = this.video
    const period = this.mobile
      ? (this.worker ? 31 : Math.max(52, Math.min(125, this.inferenceCost * 2.6)))
      : (this.worker ? 60 : 92)
    if (
      this.state !== 'on' ||
      this.pending ||
      v.readyState < 2 ||
      now - this.readAt < period ||
      this.previousVideo === v.currentTime
    )
      return
    this.readAt = now
    this.previousVideo = v.currentTime
    if (this.worker) {
      const w = this.worker
      const aspect = v.videoWidth / v.videoHeight
      this.pending = true
      createImageBitmap(v)
        .then((image) => {
          if (w !== this.worker) {
            image.close()
            return
          }
          try {
            w.postMessage({ image, time: now, aspect }, [image])
          } catch {
            image.close()
            void this.switchToLocal(w)
          }
        })
        .catch(() => {
          void this.switchToLocal(w)
        })
    } else if (this.task) {
      try {
        const start = performance.now()
        const r = this.task.detectForVideo(v, now)
        this.inferenceCost += 0.25 * (performance.now() - start - this.inferenceCost)
        this.report(
          r.landmarks.map((points, i) => ({ points, confidence: r.handedness[i]?.[0]?.score ?? 0 })),
          now,
          v.videoWidth / v.videoHeight,
        )
      } catch {
        this.stop('手势识别已暂停')
      }
    }
  }
  stop(text?: string) {
    ++this.session
    if (this.frameHandle !== undefined) this.video.cancelVideoFrameCallback?.(this.frameHandle)
    this.frameHandle = undefined
    this.deliveredAt = this.readAt = -Infinity
    this.inferenceCost = 0
    this.feedback.tracking?.('')
    this.stopWorkerSetup?.()
    this.stopWorkerSetup = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.task?.close()
    this.task = undefined
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = undefined
    this.video.pause()
    this.video.srcObject = null
    if (this.mobile) this.video.remove()
    this.state = 'off'
    this.pending = false
    this.previousVideo = -1
    this.tracker.reset()
    this.status('off', text)
  }
}
