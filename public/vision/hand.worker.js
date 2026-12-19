// Classic worker: the WASM loader uses importScripts even when the task API
// is an ES module. Only this same-origin worker receives an ImageBitmap.
let detector
self.onmessage = async ({ data }) => {
  const { image, base, time, aspect, options } = data
  try {
    if (base) {
      const { FilesetResolver, HandLandmarker } = await import('./vision_bundle.mjs')
      detector = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base), {
        baseOptions: { modelAssetPath: base + '/hand_landmarker.task', delegate: 'CPU' },
        numHands: 2,
        runningMode: 'VIDEO',
        ...options,
      })
      self.postMessage({ ready: true })
    } else if (image) {
      const result = detector.detectForVideo(image, time)
      self.postMessage({
        hands: result.landmarks.map((points, i) => ({
          points,
          confidence: result.handedness[i]?.[0]?.score ?? 0,
        })),
        time, aspect,
      })
    } else {
      detector?.close()
      self.close()
    }
  } catch {
    self.postMessage({ error: true })
  } finally {
    image?.close()
  }
}
