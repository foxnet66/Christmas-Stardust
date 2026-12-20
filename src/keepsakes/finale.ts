import { tr, wish } from '../i18n'
import * as T from 'three'
import { clamp, smooth, rng, TAU } from '../utils/math'
import type { Settings } from '../studio'
import starsVS from './finale.vert.glsl?raw'
import starsFS from './finale.frag.glsl?raw'

interface Print {
  texture: T.Texture
  aspect: number
}
interface Anchor {
  index: number
  x: number
  y: number
  w: number
  h: number
}
type PrintMesh = T.Mesh<T.PlaneGeometry, T.ShaderMaterial>

const plain = `varying vec2 frameUV;
void main(){frameUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const mountedPhoto = `uniform sampler2D photo;
uniform float fade, time;
uniform vec2 dims;
varying vec2 frameUV;
void main(){
  vec2 p=frameUV-.5;
  vec2 box=abs(p)*dims-dims*.5;
  float border=-max(box.x,box.y);
  float bevel=max(.0004,fwidth(border));
  float line=1.-smoothstep(.002,.002+bevel,abs(border-.024));
  vec3 leaf=mix(vec3(.77,.46,.19),vec3(1.,.93,.72),.5+.46*sin(time+7.*p.x+6.*p.y));
  vec3 cream=mix(vec3(1.,.96,.86),leaf,max(line,1.-smoothstep(.008,.009+bevel,border)));
  vec2 uv=p*dims/(dims-vec2(.09))+.5;
  vec4 printColor=texture2D(photo,uv);
  gl_FragColor=printColor;
  #include <colorspace_fragment>
  gl_FragColor=vec4(mix(cream,gl_FragColor.rgb,smoothstep(.044,.044+bevel,border)),fade);
}`

// Draw the greeting once into an unlit sRGB texture. Actual text metrics keep
// long names, Asian characters and multi-line blessings inside the aperture.
export function inscription(data: Settings) {
  const el = document.createElement('canvas')
  el.width = 1536
  el.height = 940
  const ctx = el.getContext('2d')!
  const cx = el.width * 0.5
  const name = data.name.trim() === 'Merry Christmas' ? '' : data.name.trim()
  const words = wish(data.blessing.trim()) || tr('致我爱的人。')
  ctx.translate(cx, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const serif = 'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", serif'
  function text(str: string, y: number, pt: number, width: number, italic = false) {
    const style = (size: number) => (italic ? 'italic ' : '') + size + 'px ' + serif
    ctx.font = style(pt)
    const size = Math.min(pt, (pt * width) / Math.max(1, ctx.measureText(str).width))
    ctx.font = style(size)
    const foil = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2)
    foil.addColorStop(0, '#ffe7ac')
    foil.addColorStop(0.43, '#fff8e7')
    foil.addColorStop(1, '#efbc72')
    ctx.fillStyle = foil
    ctx.shadowBlur = 26
    ctx.shadowColor = 'rgba(255,166,70,.57)'
    ctx.fillText(str, 0, y)
    ctx.shadowBlur = 0
  }
  const mid = name ? 457 : 489
  const heading = name ? mid - 212 : mid - 146
  text(tr('圣诞快乐'), heading, 183, 1404, true)
  let lineY = mid - 6
  if (name) {
    text(name, mid - 47, 113, 1230)
    lineY = mid + 77
  }
  ctx.fillStyle = '#f5cd8c'
  ctx.beginPath()
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 39, lineY)
    ctx.lineTo(side * 286, lineY - 1)
    ctx.lineTo(side * 39, lineY - 5)
  }
  ctx.moveTo(0, lineY - 24)
  ctx.lineTo(8, lineY - 6)
  ctx.lineTo(20, lineY - 2)
  ctx.lineTo(7, lineY + 3)
  ctx.lineTo(0, lineY + 22)
  ctx.lineTo(-7, lineY + 3)
  ctx.lineTo(-20, lineY - 2)
  ctx.lineTo(-8, lineY - 6)
  ctx.fill()
  const lines: string[] = []
  let size = 93
  for (; size >= 14; size -= 2) {
    ctx.font = size + 'px ' + serif
    lines.length = 0
    for (const paragraph of words.split('\n')) {
      let line = ''
      for (const token of paragraph.match(/[a-zA-Z0-9'’-]+|./gu) || []) {
        if (line && ctx.measureText(line + token).width > 1100) {
          lines.push(line.trim())
          line = ''
        }
        line += token
      }
      if (line.trim()) lines.push(line.trim())
    }
    if (lineY + 67 + lines.length * size * 1.22 < 868) break
  }
  const spacing = Math.min(size * 1.22, (854 - lineY - 70) / lines.length)
  lines.forEach((line, i) =>
    text(line, lineY + 60 + spacing * (i + 0.52), Math.min(size, spacing * 0.86), 1100),
  )
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function hearts() {
  const rand = rng(25122026),
    v = (x: number, y: number) => new T.Vector2(x, y)
  const curve = new T.CurvePath<T.Vector2>()
  curve.add(new T.CubicBezierCurve(v(0, 0.45), v(0.38, 1.13), v(0.975, 0.867), v(0.966, 0.404)))
  curve.add(new T.CubicBezierCurve(v(0.966, 0.404), v(0.961, -0.104), v(0.37, -0.408), v(0, -0.92)))
  const side = curve.getSpacedPoints(640)
  const fixedCount = 56000
  const xyz = new Float32Array(fixedCount * 3),
    params = new Float32Array(fixedCount * 4),
    shell = new Float32Array(fixedCount * 3),
    rays = new Float32Array(fixedCount * 4)
  const fountains = [
    [-0.82, 0.55, 0.48],
    [0.94, 0.41, 0.61],
    [-0.49, -0.37, 1.04],
    [0.56, -0.52, 0.83],
    [-0.24, 0.28, 1.52],
    [0.26, 0.58, 1.21],
    [-0.9, -0.08, 1.86],
    [0.82, -0.13, 1.65],
  ]
  // Sixty-six points share one launch vector. The last component is an
  // independent time offset, producing ballistic, slowly-falling gold trails.
  const streaks = Array.from({ length: 860 }, (_, i) => {
    const phi = rand() * TAU,
      lat = rand() * 2 - 1,
      len = Math.sqrt(1 - lat * lat)
    const power = 0.41 + rand() * 0.57
    return {
      x: len * Math.sin(phi) * power,
      y: lat * power + 0.18,
      z: len * Math.cos(phi) * power,
      cluster: i % 8,
    }
  })
  for (let i = 0; i < fixedCount; i++) {
    const a = rand(),
      b = rand(),
      c = rand()
    const r = streaks[i % streaks.length],
      ci = r.cluster
    const seed = [0.34, 0.37, 0.73, 0.756, 0.18, 0.09, 0.565, 0.582][ci]
    const sign = ci % 2 ? 1 : -1
    const trial = seed + (rand() - 0.5) * 0.54
    const point = i % 3 !== 0 ? rand() : 1 - Math.abs(1 - Math.abs(trial))
    const at = point * (side.length - 1),
      k = Math.floor(at)
    const edge = side[k].clone().lerp(side[k + 1], at - k)
    const local = Math.abs(edge.y) + edge.x
    const strand = Math.floor(rand() * 4),
      phase = point * TAU * 3.12 + (strand * TAU) / 4
    const inner = rand()
    let scale = 1,
      light = 1,
      z = 0
    if (inner < 0.41) {
      // tightly spun strands of leaf gold
      scale = 0.992 + 0.064 * Math.cos(phase) + 0.009 * (rand() - 0.5)
      z = 0.081 * Math.sin(phase)
      light = 0.337 + 0.51 * rand()
    } else if (inner < 0.83) {
      // shell with a rounded, cat's-eye cross section
      const turn = TAU * rand(),
        w = (0.064 + rand() * 0.188) * Math.sqrt(local)
      scale = 0.919 + w * Math.sin(turn) + 0.037 * (rand() - 0.5)
      z = 0.59 * w * Math.cos(turn)
      light = 0.19 + 0.57 * rand()
    } else {
      // stray starlight above and below the main rim
      scale = 0.508 + 0.903 * rand()
      z = 0.28 * (rand() - 0.5)
      light = 0.08 + 0.22 * rand()
    }
    if (c > 0.994) light *= 3.6
    if (scale < 0.8) light *= 0.38
    xyz.set([edge.x * sign * scale, edge.y * scale, z], i * 3)
    params.set([a, b, c, light], i * 4)
    shell.set(fountains[ci], i * 3)
    rays.set([r.x, r.y, r.z, rand() ** 0.74], i * 4)
  }
  const geometry = new T.BufferGeometry()
  for (const [key, array, step] of [
    ['position', xyz, 3],
    ['params', params, 4],
    ['shell', shell, 3],
    ['ray', rays, 4],
  ] as const) {
    geometry.setAttribute(key, new T.BufferAttribute(array, step))
  }
  return geometry
}

export class Finale {
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(49, 1, 0.1, 76)
  private plane = new T.PlaneGeometry(1, 1)
  private album: PrintMesh[] = []
  private stars?: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private greeting?: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private count = 0
  private active = false
  private origins = new Map<number, { x: number; y: number; size: number }>()

  start(data: Settings, photos: Print[], anchors: Anchor[] = [], width = 0, height = 0) {
    this.stop()
    this.active = true
    this.count = photos.length
    // Convert the previous frame's pixel-space pick areas to world positions
    // on our opening focal plane. Reusing the actual projected coordinates
    // handles rotated, zoomed and paged trees without a hard camera reset.
    if (height > 0 && width > 0) {
      const unit = (10 * Math.tan(T.MathUtils.degToRad(this.camera.fov * 0.5))) / height
      for (const a of anchors) {
        this.origins.set(a.index, {
          x: (a.x - width * 0.5) * unit,
          y: (height * 0.5 - a.y) * unit,
          size: (unit * Math.max(a.w, a.h)) / 1.09,
        })
      }
    }
    for (const photo of photos) {
      const ratio = clamp(photo.aspect, 0.07, 14)
      const dims = new T.Vector2(Math.min(1, ratio) + 0.09, Math.min(1, 1 / ratio) + 0.09)
      const mat = new T.ShaderMaterial({
        uniforms: {
          photo: { value: photo.texture },
          dims: { value: dims },
          fade: { value: 0 },
          time: { value: 0 },
        },
        vertexShader: plain,
        fragmentShader: mountedPhoto,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      })
      const mesh = new T.Mesh(this.plane, mat)
      this.scene.add(mesh)
      this.album.push(mesh)
    }
    const uniforms = {
      t: { value: 0 },
      aspect: { value: 1 },
      px: { value: 800 },
      travel: { value: 0 },
      origin: { value: 16 },
    }
    this.stars = new T.Points(
      hearts(),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: starsVS,
        fragmentShader: starsFS,
        depthWrite: false,
        depthTest: false,
        transparent: true,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    )
    this.stars.frustumCulled = false
    this.stars.renderOrder = -1
    this.scene.add(this.stars)
    this.greeting = new T.Mesh(
      this.plane,
      new T.MeshBasicMaterial({
        map: inscription(data),
        transparent: true,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    )
    this.greeting.renderOrder = 100
    this.scene.add(this.greeting)
  }

  render(gl: T.WebGLRenderer, t: number, width: number, height: number) {
    if (!this.active || !this.stars || !this.greeting || !width || !height) return
    const aspect = width / height
    const screen = Math.min(1, aspect)
    const span = clamp(this.count * 1.68, 11, 39)
    const lastRow = Math.max(0, Math.ceil(this.count / 2) - 1)
    const distance = this.count ? 4.6 + (span * lastRow) / (lastRow + 1) : span
    const travel = (distance + 0.33) * smooth(1.02, 5.64, t)
    const star = this.stars.material.uniforms
    star.t.value = t
    star.aspect.value = aspect
    star.px.value = gl.domElement.height
    star.travel.value = travel
    star.origin.value = span
    this.camera.aspect = aspect
    this.camera.position.z = -travel
    this.camera.updateProjectionMatrix()
    if (t < 6.02) {
      const crowded = Math.max(1, this.count / 18)
      const narrow = 1 - smooth(0.48, 1.1, aspect)
      const pairs = Math.ceil(this.count / 2)
      this.album.forEach((print, i) => {
        const delay = i / Math.max(1, this.count - 1),
          a = i % 2 ? -1 : 1
        const origin = this.origins.get(i)
        const lift = origin
          ? smooth(0.43 + 0.13 * delay, 1.64 + 0.36 * delay, t)
          : smooth(0.19 + delay * 0.48, 1.49 + 0.54 * delay, t)
        const phase = Math.floor(i / 2) * (crowded > 1 ? 2.4 : 1.65) + 0.61 * t - 0.65
        const step = Math.floor(i / 2) / Math.max(pairs, 1)
        const depth = 4.6 + span * step + (i % 2) * 0.58
        const dz = 5 + (depth - 5) * lift - travel
        const gain =
          (origin ? smooth(0.05, 0.72, t) : smooth(0, 0.45, lift)) *
          (1 - smooth(4.51, 5.82, t)) *
          smoothstepDepth(dz) *
          (0.62 + 0.38 * smooth(16, 6, dz))
        print.visible = gain > 0.001 && dz < 33
        if (!print.visible) return
        const baseX = origin?.x ?? a * (0.38 + 0.27 * Math.sin(i * 1.38)) * screen
        const baseY = origin?.y ?? 0.46 - 0.26 * (i % 5)
        const later =
          a * (0.2 * Math.sin(phase) + 1.04) * (1.05 * screen + 0.23 * aspect) * (this.count === 1 ? 0.5 : 1)
        const laterY =
          a * (0.92 * Math.sin(phase + 0.22) + 0.14 * Math.cos(phase * 2.2)) * (this.count === 1 ? 0.39 : 1)
        const extra = narrow * 0.52 * Math.tanh(laterY * 3.1)
        const bend = Math.sin(Math.PI * lift)
        print.position.set(
          baseX + (later - baseX) * lift + a * bend * 0.85 * screen,
          baseY + (laterY + extra - baseY) * lift + (1.28 + 0.32 * Math.sin(i * 1.4)) * bend,
          -5 + (5 - depth) * lift,
        )
        print.rotation.set(
          laterY * 0.162 * lift,
          origin ? -a * 0.28 * lift + 0.21 * baseX * (1 - lift) : -a * (0.54 - 0.26 * lift),
          0.072 * Math.sin(phase * 1.36) + a * bend * 0.45,
        )
        const dims = print.material.uniforms.dims.value
        const size = (0.58 + 0.42 * screen) / Math.pow(crowded, 0.35)
        const scale = (origin?.size ?? size * 0.32) * (1 - lift) + 1.18 * size * lift
        print.scale.set(scale * dims.x, scale * dims.y, 1)
        print.material.uniforms.fade.value = gain
        print.material.uniforms.time.value = t
      })
    } else {
      for (const item of this.album) item.visible = false
    }
    const enter = smooth(6.12, 7.02, t),
      exit = smooth(9.57, 10.19, t)
    const greeting = this.greeting
    greeting.visible = enter > 0 && exit < 1
    if (greeting.visible) {
      const size = 1.21 * screen * (0.88 + 0.12 * enter + 0.12 * exit)
      greeting.scale.set(size, (size * 940) / 1536, 1)
      greeting.position.set(0, screen * (0.092 - 0.103 * (1 - enter) + exit * 0.07), -travel - 2.19)
      greeting.material.opacity = enter * (1 - exit)
    }
    gl.clearDepth()
    gl.render(this.scene, this.camera)
  }

  stop() {
    for (const m of this.album) m.material.dispose()
    this.album = []
    this.origins.clear()
    this.greeting?.material.map?.dispose()
    this.greeting?.material.dispose()
    this.stars?.geometry.dispose()
    this.stars?.material.dispose()
    this.greeting = undefined
    this.stars = undefined
    this.scene.clear()
    this.active = false
  }
  dispose() {
    this.stop()
    this.plane.dispose()
  }
}
function smoothstepDepth(d: number) {
  return smooth(0.57, 2.4, d) * (1 - smooth(20, 32, d))
}
