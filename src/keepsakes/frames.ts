import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Photo } from '../studio/store'
import { clamp, rng, smooth } from '../utils/math'
import { photoCrop } from './crop'

type Point = [number, number]
type Section = [number, number, number?]
type Outline = (inset: number) => Point[]

// A single continuous moulding, with a section defined as a series of
// (fraction of the border, height of the metalwork, cavity shading) triples.
function sweep(outline: Outline, profile: Section[]) {
  const pos: number[] = [],
    uv: number[] = [],
    rgb: number[] = [],
    idx: number[] = []
  profile.forEach(([d, z, occlusion = 1], row) => {
    const path = outline(d),
      n = path.length
    for (let i = 0; i < n; i++) {
      const [x, y] = path[i],
        a = row * n + i,
        b = row * n + ((i + 1) % n)
      pos.push(x, y, z)
      uv.push(x + 0.5, y + 0.5)
      rgb.push(occlusion, occlusion, occlusion)
      if (row > 0) idx.push(a - n, b - n, b, a - n, b, a)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function disk(path: Point[], z: number, reverse = false) {
  const vertices = [0, 0, z],
    index: number[] = []
  path.forEach(([x, y], i) => {
    vertices.push(x, y, z)
    const next = ((i + 1) % path.length) + 1
    if (reverse) index.push(0, next, i + 1)
    else index.push(0, i + 1, next)
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

function bundle(geometries: T.BufferGeometry[], material: T.Material) {
  const geo = mergeGeometries(geometries)
  for (const part of geometries) part.dispose()
  return new T.Mesh(geo, material)
}

function grain(seed: number, velvet: boolean) {
  const n = 128,
    noise = rng(seed),
    pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const g = Math.floor(
      (0.48 * noise() + 0.33 * noise() + 0.12 * noise() + (velvet ? 0.065 * Math.sin(i * 0.9) : 0)) * 255,
    )
    pixels.set([g, g, g, 255], 4 * i)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(4, 5)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// The crystal picks up two broad softboxes along its cut edge. The sky is
// visible through the mount, without a full-resolution transmission target.
function polish(m: T.MeshPhysicalMaterial, mode: number) {
  m.customProgramCacheKey = () => 'memory-finish-' + mode
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 mountUV;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nmountUV=uv;')
    shader.fragmentShader =
      'varying vec2 mountUV;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        (mode === 3
          ? `
        float lens=dot(mountUV,vec2(.87,.54))+.25*normal.x+.11*normal.y-.18*normalize(vViewPosition).x;
        float cut=exp(-abs(lens-.32)*20.)+.81*exp(-abs(lens-.88)*25.)+.71*exp(-abs(lens-.93)*92.);
        float angle=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight=outgoingLight*.34+vec3(.77,.91,1.)*(cut*1.21+angle*.75);
        diffuseColor.a*=clamp(.46+angle*1.95+cut*1.63,.46,1.95);
      `
          : `
        vec2 q=floor(mountUV*vec2(828.,635.));
        float weave=fract(52.982*fract(dot(q,vec2(.06711056,.00583715))))-.5;
        float close=1.-smoothstep(.0018,.0051,length(fwidth(mountUV)));
        outgoingLight*=1.+weave*close*${mode === 4 ? '.32' : '.14'};
      `) + '\n#include <opaque_fragment>',
      )
  }
}

function glints(outline: Outline, w: number, h: number) {
  const sets = new T.Group()
  const uniforms = {
    uOpacity: { value: 1 },
    intensity: { value: 0 },
    clock: { value: 0 },
    extent: { value: new T.Vector2(w * 0.5, h * 0.5) },
  }
  const edge = sweep(outline, [
    [-0.54, 0.031, 0],
    [-0.18, 0.031, 0.12],
    [0, 0.031, 1],
    [0.1, 0.031, 0.25],
    [0.23, 0.031, 0],
  ])
  const fringe = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
      attribute vec3 color;
      varying float v;
      void main(){v=color.r;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying float v;
      uniform float intensity, uOpacity;
      void main(){gl_FragColor=vec4(1.,.66,.25,v*intensity*uOpacity*.84);}
    `,
  })
  const rim = new T.Mesh(edge, fringe)
  rim.renderOrder = 11
  sets.add(rim)
  const g = new T.BufferGeometry(),
    params: number[] = [],
    r = rng(451)
  for (let i = 0; i < 2; i++) for (let k = 0; k < 224; k++) params.push(k / 224, i, r())
  for (let i = 0; i < 120; i++) params.push(r(), 2, r())
  g.setAttribute('position', new T.Float32BufferAttribute(params, 3))
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
      uniform float intensity,clock;
      uniform vec2 extent;
      varying float light;
      void main(){
        float k=position.x,cycle=position.y,j=position.z;
        float dir=cycle>.5?-1.:1.;
        float angle=clock*(1.76+.36*cycle)*dir+cycle*1.47-k*4.5*dir;
        vec2 radius=extent*1.31+vec2(.047,.03);
        vec3 point;
        if(cycle<1.5){
          vec2 p=radius*vec2(cos(angle),sin(angle));
          float tilt=.42*dir+.08*cos(clock*.78+cycle);
          point=vec3(mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p,.06+.31*sin(angle+.68));
          point.xy+=vec2(cos(77.*j),sin(77.*j))*(j-.5)*(.006+.056*k);
          light=.9*pow(1.-k,1.42)*(.21+.9*j)+1.95*exp(-96.*k);
        }else{
          float phase=fract(k+clock*(.38+.21*j));
          float theta=3.7*phase+j*196.;
          point=vec3((1.03+1.25*pow(1.-phase,2.))*radius*vec2(cos(theta),sin(theta)),.38*cos(2.7*theta));
          light=sin(phase*3.14159)*.8*(.2+.8*j);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        gl_PointSize=clamp((1.42+3.2*light)*(.65+.65*j),1.,10.);
        light*=intensity;
      }
    `,
    fragmentShader: `
      varying float light;
      uniform float uOpacity;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        gl_FragColor=vec4(1.,.75,.37,uOpacity*light*(exp(-10.*d)+.34*exp(-2.6*d)));
      }
    `,
  })
  const sparks = new T.Points(g, shader)
  sparks.frustumCulled = false
  sparks.renderOrder = 12
  sets.add(sparks)
  return { sets, uniforms }
}

// The mount is separate so the chain collapses into its pivot as the
// keepsake leaves the tree, without moving the picture's centre.
function pendant(w: number, h: number, arch: number, metal: T.Material) {
  const pieces: T.BufferGeometry[] = []
  function ring(x: number, y: number, z: number, r: number, angle = 0) {
    pieces.push(new T.TorusGeometry(r, r * 0.205, 5, 12).rotateY(angle).translate(x, y, z))
  }
  ring(0, 0.311, 0, 0.019)
  for (const side of [-1, 1]) {
    const x = w * 0.236 * side
    const y = arch * (Math.sqrt(1 - ((x * 2) / w) ** 2) - 1)
    const start = new T.Vector3(x, y + 0.01, 0),
      end = new T.Vector3(0, 0.299, 0)
    const delta = end.clone().sub(start),
      angle = -Math.atan2(delta.x, delta.y)
    ring(x, y + 0.006, 0, 0.016)
    pieces.push(new T.CylinderGeometry(0.012, 0.019, 0.016, 12).translate(x, y - 0.002, 0))
    const n = Math.round(delta.length() / 0.024)
    for (let i = 0; i < n; i++) {
      const p = start.clone().lerp(end, (i + 0.5) / n)
      pieces.push(
        new T.TorusGeometry(0.008, 0.0024, 4, 10)
          .scale(0.93, delta.length() / n / 0.012, 1)
          .rotateY(i % 2 ? 1.02 : -0.28)
          .rotateZ(angle)
          .translate(p.x, p.y, p.z),
      )
    }
  }
  const mount = bundle(pieces, metal)
  mount.position.y = h / 2
  return mount
}

export function makeFrame(photo: Photo, texture: T.Texture, aspect: number) {
  const group = new T.Group()
  const style = clamp(Math.round(photo.style) || 0, 0, 4)
  const paper = style === 0,
    arch = style === 1,
    brass = style === 2,
    crystal = style === 3,
    velvet = style === 4
  const crop = photoCrop(aspect, photo.x, photo.y, style)
  const rim = [0.048, 0.066, 0.083, 0.058, 0.068][style]
  const extra = paper ? 0.093 : 0
  const windowW = Math.min(1, crop.ratio),
    windowH = Math.min(1, 1 / crop.ratio)
  const scale = 1 / Math.max(windowW + 2 * rim, windowH + 2 * rim + extra)
  const width = (windowW + 2 * rim) * scale,
    height = (windowH + 2 * rim + extra) * scale
  const lip = rim * scale,
    offset = (extra * scale) / 2
  const arc = arch ? Math.min(width * 0.5, height * 0.33) : 0
  const outline: Outline = (d) => {
    const path: Point[] = [],
      bx = 0.5 * width - d * lip,
      top = 0.5 * height - d * lip,
      bottom = -0.5 * height + d * (lip + 2 * offset)
    const radius = Math.max(0.006, lip * ((crystal ? 0.67 : paper ? 0.49 : 1.05) - d * 0.83))
    function turn(cx: number, cy: number, rx: number, ry: number, start: number, N = 6) {
      for (let i = 0; i <= N; i++) {
        const a = ((start + i / N) * Math.PI) / 2
        path.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
      }
    }
    if (arch) {
      // Circular shoulders and a shallower elliptical crown for landscapes.
      const ry = arc - d * lip
      for (let i = 0; i <= 44; i++) {
        const a = (Math.PI * i) / 44
        path.push([bx * Math.cos(a), top - ry + ry * Math.sin(a)])
      }
    } else {
      turn(bx - radius, top - radius, radius, radius, 0)
      turn(-bx + radius, top - radius, radius, radius, 1)
    }
    turn(-bx + radius, bottom + radius, radius, radius, 2)
    turn(bx - radius, bottom + radius, radius, radius, 3)
    return path
  }
  const gold = new T.MeshStandardMaterial({
    color: brass ? 0xe7b675 : crystal ? 0xf4e3c0 : 0xffd894,
    metalness: 0.83,
    roughness: 0.232,
    envMapIntensity: 1.24,
  })
  const base = new T.MeshPhysicalMaterial({
    color: [0xd2c5ad, 0xe6b971, 0xb87d3a, 0xc5ebff, 0x500b1c][style],
    metalness: arch || brass ? 0.84 : 0,
    roughness: [0.74, 0.255, 0.34, 0.09, 0.87][style],
    vertexColors: true,
    envMapIntensity: crystal ? 1.42 : 1.06,
    clearcoat: crystal ? 0.98 : arch ? 0.18 : 0,
    clearcoatRoughness: 0.15,
    opacity: crystal ? 0.53 : 1,
    transparent: crystal,
    depthWrite: !crystal,
    sheen: velvet ? 0.65 : 0,
    sheenColor: 0xac2635,
    sheenRoughness: 0.63,
    bumpMap: grain(724 + style, velvet),
    bumpScale: paper ? 0.00031 : velvet ? 0.0006 : crystal ? 0.000016 : 0.00007,
  })
  if (crystal || paper || velvet) polish(base, style)
  const depth = paper ? 0.012 : 0.036
  const silhouette: Section[] = paper
    ? [
        [0.04, -depth, 0.45],
        [0, -0.009, 0.64],
        [0, 0.009],
        [0.047, 0.012],
        [0.948, 0.012],
        [1, 0.01, 0.71],
        [1, 0.001, 0.42],
      ]
    : velvet
      ? [
          [0.1, -depth, 0.51],
          [0, -0.025, 0.64],
          [0, 0.005, 0.86],
          [0.075, 0.018],
          [0.25, 0.027],
          [0.48, 0.032],
          [0.66, 0.03],
          [0.82, 0.023],
          [0.95, 0.021, 0.84],
          [1, 0.007, 0.41],
        ]
      : crystal
        ? [
            [0.2, -depth],
            [0, -0.015],
            [0, 0.013],
            [0.26, 0.032],
            [0.68, 0.032],
            [0.9, 0.02],
            [1, 0.004],
          ]
        : [
            [0.1, -depth, 0.54],
            [0, -0.025, 0.77],
            [0, 0.012],
            [0.064, 0.021],
            [0.12, 0.028],
            [0.18, 0.03],
            [0.25, 0.027],
            [0.31, 0.016, 0.7],
            [0.34, 0.014, 0.4],
            [0.39, 0.017, 0.75],
            [0.5, 0.017],
            [0.63, 0.017],
            [0.72, 0.019],
            [0.78, 0.017, 0.48],
            [0.84, 0.024],
            [0.89, 0.028],
            [0.95, 0.022],
            [1, 0.005, 0.42],
          ]
  const moulding = new T.Mesh(sweep(outline, silhouette), base)
  moulding.castShadow = moulding.receiveShadow = true
  group.add(moulding)
  const back = disk(outline(crystal ? 1 : silhouette[0][0]), -depth, true)
  group.add(
    new T.Mesh(
      back,
      new T.MeshStandardMaterial({
        color: paper ? 0xe9d9ba : crystal ? 0x74889b : 0x451e14,
        roughness: 0.7,
      }),
    ),
  )
  // Apply the crop to UVs, never to the shared sRGB texture. The photograph
  // is intentionally unlit and does not participate in the HDR bloom pass.
  // A narrow, softly graded shadow under the rabbet leaves the centre of
  // the print untouched. Its coordinates still sample the original pixels.
  const face = sweep(outline, [
    [0.995, 0.009, paper ? 0.81 : 0.59],
    [1.045, 0.009, 0.89],
    [1.21, 0.009, 1],
  ])
  const section = outline(1.21).length,
    fill: number[] = []
  const pos = face.getAttribute('position')
  for (let i = 1; i < section - 1; i++)
    fill.push(pos.count - section, pos.count - section + i, pos.count - section + i + 1)
  face.setIndex([...Array.from(face.index!.array), ...fill])
  const points = face.getAttribute('position'),
    coords: number[] = []
  for (let i = 0; i < points.count; i++) {
    const u = clamp(points.getX(i) / (scale * windowW) + 0.5)
    const v = clamp(0.5 - (points.getY(i) - offset) / (scale * windowH))
    coords.push(crop.left + crop.width * u, 1 - crop.top - crop.height * v)
  }
  face.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  const print = new T.Mesh(
    face,
    new T.MeshBasicMaterial({ map: texture, toneMapped: false, fog: false, vertexColors: true }),
  )
  print.name = 'Memory · original colour'
  group.add(print)

  const relief: T.BufferGeometry[] = []
  const rail = (d: number, r: number, z: number) => {
    const strip = sweep(outline, [
      [d - r, z - 0.004],
      [d - r * 0.86, z],
      [d, z + 0.001],
      [d + r * 0.86, z],
      [d + r, z - 0.004],
    ])
    strip.deleteAttribute('color')
    relief.push(strip)
  }
  function pearl(x: number, y: number, z: number, r: number, ry = r, angle = 0) {
    relief.push(
      new T.SphereGeometry(1, 8, 5)
        .scale(r, ry, r * 0.88)
        .rotateZ(angle)
        .translate(x, y, z),
    )
  }
  function wire(points: T.Vector3[], r: number, n = 12) {
    relief.push(new T.TubeGeometry(new T.CatmullRomCurve3(points), n, r, 5, false))
  }
  function compass(x: number, y: number, z: number, size: number) {
    pearl(x, y, z, 0.16 * size, 0.98 * size)
    pearl(x, y, z, 0.73 * size, 0.15 * size)
    for (const s of [-1, 1]) pearl(x, y, z, 0.11 * size, 0.52 * size, (s * Math.PI) / 4)
  }

  if (paper) {
    const y = -height * 0.5 + 0.5 * lip + offset
    compass(0, y, 0.013, 0.027)
    for (const s of [-1, 1]) {
      pearl(s * 0.036, y, 0.013, 0.0025)
      pearl(s * 0.093, y, 0.013, 0.048, 0.0013)
    }
  } else if (arch) {
    rail(0.13, 0.061, 0.03)
    rail(0.867, 0.06, 0.027)
    const n = Math.floor(width * 47)
    for (let i = 0; i <= n; i++) {
      const a = (i * Math.PI) / n
      const x = (0.5 * width - 0.55 * lip) * Math.cos(a),
        y = 0.5 * height - arc + (arc - 0.55 * lip) * Math.sin(a)
      if (Math.abs(x) > 0.034) pearl(x, y, 0.018, 0.0043, 0.0103, 0.5 * Math.PI + a)
    }
    compass(0, 0.5 * height - lip * 0.51, 0.022, lip * 0.4)
    for (const s of [-1, 1]) {
      const x = s * (0.5 * width - 0.545 * lip)
      const low = -0.5 * height + lip * 1.15,
        high = 0.5 * height - arc
      wire(
        [new T.Vector3(x, low, 0.02), new T.Vector3(x, (low + high) / 2, 0.02), new T.Vector3(x, high, 0.02)],
        0.0043,
        3,
      )
      for (const y of [low, high]) pearl(x, y, 0.023, 0.009, 0.013)
    }
  } else if (brass) {
    rail(0.14, 0.047, 0.031)
    rail(0.78, 0.029, 0.0215)
    rail(0.901, 0.05, 0.028)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const ox = sx * (0.5 * width - 0.57 * lip),
          oy = sy * (0.5 * height - 0.57 * lip)
        pearl(ox, oy, 0.022, 0.013, 0.022, -sx * sy * 0.77)
        for (const axis of [0, 1]) {
          const pt = (s: number, t: number, z: number) =>
            new T.Vector3(ox - sx * (axis ? t : s) * lip, oy - sy * (axis ? s : t) * lip, z)
          const scroll = [
            pt(0, 0, 0.022),
            pt(0.52, -0.14, 0.023),
            pt(1.04, 0.14, 0.021),
            pt(1.32, 0.06, 0.022),
            pt(1.29, -0.13, 0.022),
            pt(1.12, -0.16, 0.023),
            pt(1.11, -0.047, 0.023),
          ]
          wire(scroll, 0.0035, 22)
          const last = scroll[scroll.length - 1]
          pearl(last.x, last.y, last.z, 0.005)
          for (const [s, t, a] of [
            [0.47, 0.102, 0.43],
            [0.81, -0.134, -0.27],
            [1.62, 0, 0.07],
          ]) {
            const p = pt(s, t, 0.022)
            pearl(p.x, p.y, p.z, 0.0053, 0.019, sx * sy * (axis ? -a : a + Math.PI * 0.5))
          }
        }
      }
    for (const s of [-1, 1]) {
      compass(0, s * (0.5 * height - lip * 0.53), 0.021, lip * 0.29)
      compass(s * (0.5 * width - lip * 0.53), 0, 0.021, lip * 0.29)
    }
  } else if (crystal) {
    rail(0.96, 0.034, 0.018)
    rail(0.054, 0.024, 0.019)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const x = s * (0.5 * width - 0.5 * lip),
          y = t * (0.5 * height - 0.5 * lip)
        pearl(x, y, 0.028, 0.012)
        relief.push(new T.TorusGeometry(0.014, 0.0027, 6, 14).translate(x, y, 0.034))
      }
  } else {
    rail(0.121, 0.064, 0.0235)
    rail(0.82, 0.047, 0.026)
    rail(0.943, 0.053, 0.022)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const x = s * (0.5 * width - 0.49 * lip),
          y = t * (0.5 * height - 0.49 * lip)
        const corner = [
          new T.Vector3(x - s * 0.057, y, 0.033),
          new T.Vector3(x - s * 0.018, y - t * 0.018, 0.034),
          new T.Vector3(x, y - t * 0.057, 0.033),
        ]
        wire(corner, 0.002, 12)
        compass(x, y, 0.034, 0.015)
      }
  }
  group.add(bundle(relief, gold))
  const chain = pendant(width, height, arc, gold)
  group.add(chain)
  const { sets, uniforms } = glints(outline, width, height)
  group.add(sets)
  group.name = 'Memory · ' + photo.id
  const update = (hover: number, focus: number, time: number) => {
    chain.scale.y = 1 - smooth(0.02, 0.62, focus)
    chain.visible = chain.scale.y > 0.04
    const brightness = hover * (1 - smooth(0.12, 0.69, focus))
    sets.visible = brightness > 0.002
    uniforms.clock.value = time
    uniforms.intensity.value = brightness
  }
  update(0, 0, 0)
  return { group, width, height, update }
}
