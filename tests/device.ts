import { Experience } from '../src/keepsakes/experience'
import { Sound } from '../src/audio/score'
import { Controls } from '../src/ui/controls'
import { World } from '../src/scenes/world'
import { Quality } from '../src/core/quality'

// Local development only. The production entry point never imports this file.
const canvas = document.querySelector('canvas')!,
  out = document.querySelector('output')!
if (!canvas.getContext('webgl2')) out.textContent = '此浏览器未启用 WebGL2，无法进行硬件实测。'
else {
  const app = new World(canvas)
  const sound = new Sound(),
    ui = new Controls(() => {})
  const experience = new Experience(canvas, app, ui, sound, () => {})
  let disposed = false
  function release() {
    if (disposed) return
    disposed = true
    experience.dispose()
    sound.dispose()
    ui.dispose()
    app.dispose()
  }
  const mobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 570
  const level = new Quality(mobile, navigator.hardwareConcurrency <= 4)
  const size = () => app.size(innerWidth, innerHeight, devicePixelRatio, level.tier, mobile)
  const samples: number[] = [],
    raw: number[] = []
  let last = 0,
    seconds = 0,
    notify = 0,
    prior = -1
  let raf = 0
  function tick(now: number) {
    const dt = last ? (now - last) / 1000 : 0
    last = now
    if (level.sample(dt)) size()
    const event = Math.floor(seconds / 3)
    if (event !== prior) {
      if (event > 1 && event % 3 === 0) app.seq.set(false)
      if (event > 1 && event % 3 === 1) app.seq.set(true)
      if (event > 1 && event % 3 === 2) app.seq.burst()
      prior = event
    }
    app.yaw += dt * 0.24
    const step = Math.min(0.45, dt)
    experience.before(step)
    app.frame(step)
    experience.after(step)
    if (seconds >= 6 && dt > 0) {
      samples.push(dt)
      raw.push(dt)
      if (samples.length > 180) samples.shift()
    }
    seconds += dt
    notify -= dt
    const stop = seconds >= 66
    if (notify < 0 || stop) {
      const group = stop ? raw : samples
      const sorted = group.slice().sort((a, b) => a - b)
      const fps = group.length / (group.reduce((a, b) => a + b, 0) || 1)
      const info = app.renderer.info
      out.textContent = [
        stop
          ? '60 秒采样完成'
          : seconds >= 6
            ? '采样中，剩余 ' + Math.ceil(66 - seconds) + ' 秒'
            : '开场预热中',
        '当前画质 ' + ['低', '中', '高'][level.tier] + '   ' + canvas.width + ' × ' + canvas.height,
        (stop ? '全程平均 ' : '最近平均 ') +
          fps.toFixed(1) +
          ' FPS    P95 ' +
          ((sorted[Math.floor(sorted.length * 0.95)] || 0) * 1000).toFixed(1) +
          ' ms',
        '当前点数 ' + info.render.points.toLocaleString() + '   绘制 ' + info.render.calls + ' 次',
        '几何体 ' +
          info.memory.geometries +
          '   纹理 ' +
          info.memory.textures +
          '   程序 ' +
          info.programs?.length,
        '仅在设备本机统计',
      ].join('\n')
      notify = 0.4
    }
    if (!stop) raf = requestAnimationFrame(tick)
    else {
      window.removeEventListener('resize', size)
      release()
    }
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
  })
  window.addEventListener('resize', size)
  addEventListener('pagehide', () => {
    cancelAnimationFrame(raf)
    release()
  })
  size()
  void experience
    .load()
    .then(() => {
      if (!disposed) raf = requestAnimationFrame(tick)
    })
    .catch(() => {
      out.textContent = '本机素材未就绪，请检查照片和礼盒配置。'
      release()
    })
}
