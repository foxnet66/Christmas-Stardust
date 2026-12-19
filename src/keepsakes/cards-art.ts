import type { Gift } from '../studio'
import { rng, TAU } from '../utils/math'

// All eight tiny watercolours are drawn on demand. The contours are washed with
// several transparent layers of pigment, then finished with a much finer nib.
export function vignette(kind: Gift['type']) {
  const paper = document.createElement('canvas')
  const c = paper.getContext('2d')!
  paper.width = 720
  paper.height = 396
  paper.setAttribute('aria-hidden', 'true')
  const random = rng(1421)
  const r = () => random() - 0.5
  const ink = '#653f2e',
    gold = '#bc8131',
    pale = '#ffe6a2',
    cream = '#fffcef'
  const wine = '#921a33',
    red = '#cf5344',
    pine = '#1d4e49',
    sage = '#5f917e'
  const night = '#244059',
    blue = '#618bad',
    honey = '#df9b42'
  c.scale(3, 3)
  c.lineJoin = c.lineCap = 'round'
  function line(d: string, color = ink, width = 0.65, opacity = 0.9) {
    c.save()
    c.lineWidth = width
    c.strokeStyle = color
    c.globalAlpha = opacity
    c.stroke(new Path2D(d))
    c.restore()
  }
  function oval(x: number, y: number, a: number, b: number, color: string, opacity = 1, tilt = 0) {
    c.save()
    c.fillStyle = color
    c.globalAlpha = opacity
    c.beginPath()
    c.ellipse(x, y, a, b, tilt, 0, TAU)
    c.fill()
    c.restore()
  }
  function wash(d: string, colors: string[], depth = 0.83, nib: string | null = ink, angle = 0) {
    const shape = new Path2D(d)
    const g = c.createLinearGradient(118 - angle, 13, 120 + angle, 119)
    colors.forEach((color, k) => g.addColorStop(k / (colors.length - 1), color))
    c.save()
    c.fillStyle = g
    for (let i = 0; i < 8; i++) {
      const f = i < 3 ? 3.25 : 1.15
      c.save()
      c.translate(r() * f, r() * f)
      c.globalAlpha = depth * (i < 3 ? 0.17 : 0.36)
      c.fill(shape)
      c.restore()
    }
    c.clip(shape)
    for (let i = 0; i < 95; i++) {
      oval(
        120 + 174 * r(),
        66 + 116 * r(),
        2 + 8 * random(),
        1 + random() * 3,
        random() > 0.49 ? cream : colors[colors.length - 1],
        0.03 + random() * 0.095,
        r(),
      )
    }
    c.restore()
    if (nib) line(d, nib, 0.6, 0.85)
  }
  function star(x: number, y: number, a: number, col = gold) {
    c.save()
    c.translate(x, y)
    c.scale(a / 9, a / 9)
    c.fillStyle = col
    c.fill(new Path2D('M0 -11 Q.65 -1 7 0 Q.65 .8 0 11 Q-.65 1 -7 0 Q-.65 -.8 0 -11'))
    c.restore()
  }
  function berry(x: number, y: number, a = 3) {
    oval(x, y, a, a * 0.97, wine)
    oval(x - 0.35, y - 0.65, a * 0.86, a * 0.8, red, 0.75)
    oval(x - 1, y - 1.15, a * 0.24, a * 0.18, cream, 0.88)
  }
  function foliage(x: number, y: number, scale: number, flip = 1) {
    c.save()
    c.translate(x, y)
    c.scale(scale * flip, scale)
    line('M0 0 C21 2 34 -19 43 -22 M21 -5 Q30 -5 41 -3 M15 -3 Q19 -8 17 -20', pine, 1.15)
    for (let i = 0; i < 10; i++) {
      c.save()
      const p = i / 10
      c.translate(5 + 36 * p, -0.4 - 21 * p ** 1.5)
      c.rotate(-0.76 + p * 0.35)
      for (const side of [-1, 1]) {
        const l = (5 + 7 * random()) * (1 - 0.23 * p)
        line(
          'M0 0q2 ' + side * l * 0.8 + ' ' + l * 0.63 + ' ' + side * l,
          random() > 0.45 ? pine : sage,
          1.3,
          0.8,
        )
        line('M0 0L' + l * 0.85 + ' ' + side * 0.5 * l, gold, 0.45, 0.62)
      }
      c.restore()
    }
    line('M32 -3 Q37 -7 43 -6M30 -4L40 -1', sage, 2.3)
    berry(25, -6, 4)
    berry(30, -3, 3.1)
    berry(30, -10, 3.2)
    c.restore()
  }
  const bg = kind === 'movie' || kind === 'travel' || kind === 'wish' || kind === 'video' ? blue : honey
  for (let i = 0; i < 54; i++) {
    const p = random() * TAU,
      a = random()
    oval(
      119 + Math.cos(p) * 69 * a,
      70 + Math.sin(p) * 38 * a,
      15 + random() * 15,
      8 + random() * 13,
      bg,
      0.032 + random() * 0.036,
      0.35 * r(),
    )
  }
  for (let i = 0; i < 164; i++) {
    const p = random() * TAU,
      a = 0.44 + random() * 0.69,
      radius = 0.15 + random() ** 5 * 1.4
    oval(
      120 + Math.cos(p) * 95 * a,
      69 + Math.sin(p) * 51 * a,
      radius,
      radius * (1 + r() * 0.5),
      random() > 0.23 ? gold : bg,
      random() * 0.7 + 0.2,
    )
  }
  for (let i = 0; i < 9; i++)
    oval(116 + r() * 28, 112 + r() * 7, 46 + random() * 20, 2.5 + random() * 3.5, ink, 0.053, 0.018 * r())
  switch (kind) {
    case 'tea': {
      line('M124 51 L146 9 M124 51 L146 9', wine, 6)
      line('M123 51 L145 9', red, 2.5)
      line('M129 38l6 -1m-2 -7l6 -1m-2 -7l6 -1m-2 -7l6 -1', cream, 1.65)
      wash('M85 37 Q121 31 151 38 L142 106 Q119 118 94 106Z', [cream, pale, '#dd944e', '#89512b'])
      wash('M87 49 Q99 44 114 49 Q132 54 149 46 L143 88 L92 88Z', [pale, cream, '#9e5524'], 0.88, null)
      line('M91 67C107 60 123 76 146 64M94 80Q120 85 144 80', cream, 1.7, 0.52)
      for (let i = 0; i < 16; i++) {
        const x = 98 + (i % 6) * 7.8 + (i > 11 ? 5 : 0) + r() * 2,
          y = 102 - Math.floor(i / 6) * 6.8 + r() * 3
        oval(x, y, 3.4, 3.5, '#412026', 0.92)
        oval(x - 0.8, y - 1, 1.1, 0.75, pale, 0.59)
      }
      wash('M81 36Q118 30 155 37L155 43Q121 46 81 42ZM86 36Q88 25 92 25Q123 21 145 26Q151 28 151 36Z', [
        cream,
        '#ffe5c5',
        gold,
      ])
      line('M88 34Q123 30 149 35M95 44L100 88', cream, 2.6)
      oval(118, 67, 14, 14, wine)
      oval(118, 67, 12, 12, gold)
      oval(118, 67, 11.15, 11.15, wine)
      star(118, 67, 8, pale)
      foliage(144, 108, 1.13)
      foliage(96, 113, 0.67, -1)
      break
    }
    case 'dinner': {
      for (const [x, a, y] of [
        [104, 0.29, 21],
        [136, -0.29, 24],
      ]) {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        wash('M-12 0Q-13 35 -7 44Q0 51 8 44Q13 37 12 0Q-1 3 -12 0Z', [cream, pale, cream], 0.55, gold)
        wash('M-11 16Q-6 19 11 12Q13 42 1 46Q-10 46 -11 16Z', [pale, honey, '#ae692a'], 0.91, null)
        line('M-11 0Q1 -3 12 0M0 47L0 79Q1 84 13 85Q0 88 -12 85Q-2 84 0 79', gold, 1.2)
        line('M-8 7 Q-9 32 -5 39M8 8L8 27', cream, 1.6)
        for (let j = 0; j < 14; j++) oval(r() * 12, 30 + r() * 21, 0.7, 0.8, cream, 0.85)
        c.restore()
      }
      wash('M111 62L126 62L127 106L111 107Z', [cream, '#ecd9ac', honey])
      line('M118 62L119 56', ink, 1)
      wash('M118 59Q112 55 118 44Q126 59 118 59Z', [pale, honey, red], 0.9, gold)
      foliage(101, 112, 0.84, -1)
      foliage(125, 113, 0.96)
      berry(112, 109, 4)
      berry(105, 106)
      star(122, 10, 6)
      break
    }
    case 'travel': {
      wash('M27 92L72 53L86 61L99 42L129 82L153 63L207 96L181 100L62 104Z', [cream, blue, night], 0.73, null)
      wash(
        'M46 87L78 63L86 70L101 42L141 85L183 69L205 96L173 102L67 99Z',
        [cream, '#92abc2', pine],
        0.76,
        null,
      )
      wash('M70 78L100 41L129 73L108 64L116 72L101 63L93 68L98 59Z', [cream, cream], 0.95, null)
      for (let i = 0; i < 22; i++) {
        const x = 40 + random() * 154,
          y = 98 + random() * 9
        const h = 8 + random() * 20
        line('M' + x + ' ' + y + 'v-' + h, pine, 0.9, 0.68)
        for (let j = 0; j < 7; j++) {
          const b = h * (0.15 + j * 0.115)
          for (const side of [-1, 1])
            line(
              'M' + x + ' ' + (y - h + b) + 'l' + side * b * 0.28 + ' ' + b * 0.23,
              i % 2 ? pine : sage,
              1.6,
              0.8,
            )
        }
      }
      wash('M36 105Q66 93 101 100T211 100Q173 115 119 117T36 105Z', [cream, cream, '#9bbdbe'], 0.97, null)
      c.save()
      c.translate(145, 14)
      c.rotate(0.1)
      wash('M-6 53C-16 40 -35 24 -22 8C-13 -6 10 -8 21 7Q35 24 6 53Z', [red, wine, ink], 0.98)
      wash(
        'M-4 53C-11 35 -24 8 -5 -3C-10 14 -8 33 -2 53ZM3 53C7 33 11 8 4 -3C24 7 11 39 5 53Z',
        [cream, honey, pale],
        0.95,
        gold,
      )
      line('M-6 53L-4 62H4L6 53M-8 52H8M-21 29Q-1 38 22 29', gold, 1.3)
      wash('M-5 61H5L4 68H-4Z', [gold, ink])
      c.restore()
      line('M54 44q6 -1 10 4q0 -6 7 -8M45 37q4 -1 7 3q1 -5 6 -6', night, 1)
      break
    }
    case 'movie': {
      for (const [x, y, q] of [
        [83, 48, 25],
        [132, 39, 29],
      ]) {
        oval(x, y, q, q, night, 0.93)
        oval(x, y, q - 1.2, q - 1.2, honey, 0.93)
        oval(x, y, q - 2.5, q - 2.5, night, 0.95)
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5
          const cx = x + 0.58 * q * Math.cos(a),
            cy = y + 0.58 * q * Math.sin(a)
          oval(cx, cy, q * 0.243, q * 0.243, pale)
          oval(cx + 0.44, cy + 0.65, q * 0.215, q * 0.215, cream)
        }
        oval(x, y, 3.5, 3.5, honey)
        oval(x, y, 1.5, 1.5, cream)
      }
      wash('M145 79L206 46L209 115L144 93Z', [pale, '#ffd883', cream], 0.6, null)
      wash('M126 79L161 71L161 98L126 90Z', [pale, honey, ink])
      wash('M74 68H136Q141 69 141 76V102H69V75Q69 68 74 68Z', [red, '#be5340', wine])
      line('M74 73H136V98H74ZM83 79H99M83 83H99M83 87H99M83 91H99', pale, 1.25)
      oval(122, 85, 8, 8, gold)
      oval(122, 85, 6.5, 6.5, night)
      star(122, 85, 5, pale)
      line('M82 103L78 110M127 103L131 110', night, 5)
      foliage(152, 111, 0.79)
      break
    }
    case 'letter': {
      foliage(136, 83, 1.66)
      foliage(98, 69, 1.54, -1)
      c.save()
      c.translate(119, 68)
      c.rotate(-0.097)
      wash('M-53 -13L-6 -48Q0 -52 6 -48L53 -13L53 43H-53Z', [cream, '#f6e1be', '#b88d5f'])
      wash('M-45 -15V-32H43V29H-45Z', [cream, cream, '#ead6ae'])
      line('M-33 -21h37M-32 -15h64M-32 -9H29M-32 -3H23', ink, 0.8, 0.57)
      wash('M-53 -13L0 19L53 -13V43H-53Z', [pale, cream, '#ecd7ad'], 0.98, gold)
      wash('M-53 43L-7 8Q0 4 7 8L53 43Z', [cream, cream, '#fcf1cd'], 1, gold)
      oval(0, 13, 12, 11.8, wine)
      oval(0, 13, 10.5, 10.4, red)
      oval(0, 13, 9, 9, wine)
      star(0, 13, 7, pale)
      c.restore()
      foliage(93, 113, 0.98, -1)
      break
    }
    case 'audio': {
      wash('M89 77C70 52 116 26 125 79L150 73C123 16 67 19 82 80Z', [pale, honey, '#84501e'])
      wash('M106 72Q137 66 107 26L185 60Q158 54 129 79Z', [cream, honey, ink])
      c.save()
      c.translate(146, 36)
      c.rotate(0.45)
      oval(0, 0, 42, 20, ink)
      oval(0, 0, 41, 19, pale)
      oval(0, 0, 38, 17, honey)
      oval(4, 0, 32, 15, ink, 0.63)
      oval(5, 0, 23, 12, ink, 0.7)
      oval(6, 4, 13, 7, night, 0.55)
      for (let i = 0; i < 8; i++)
        line('M5 5L' + Math.cos((i * TAU) / 8) * 38 + ' ' + Math.sin((i * TAU) / 8) * 16, pale, 0.75, 0.58)
      c.restore()
      wash('M73 82H157V107H73Z', [pine, sage, pine])
      oval(114, 80, 42, 7, night)
      oval(114, 79, 33, 4.5, blue, 0.58)
      oval(114, 79, 25, 4, night)
      oval(114, 79, 10, 2.8, red)
      line('M78 86H152V103H78ZM72 106H158M72 109H158', gold, 1.3)
      line('M156 95Q174 99 176 83L186 84M75 54Q54 53 58 68L84 78', gold, 2.5)
      oval(183, 83, 5, 2.6, wine)
      foliage(85, 116, 0.9, -1)
      break
    }
    case 'video': {
      c.save()
      c.translate(120, 66)
      c.rotate(-0.14)
      wash('M-69 -41H69V41H-69Z', [night, night, '#132639'], 0.94)
      for (let i = 0; i < 19; i++)
        for (const y of [-38, 33]) {
          c.fillStyle = cream
          c.fillRect(-65 + i * 7, y, 4.1, 4.5)
        }
      wash('M-52 -30H52V30H-52Z', [night, blue, '#ffb371', cream])
      oval(27, -11, 8, 8, pale)
      wash('M-51 8Q-27 -3 1 10T51 6V30H-51Z', [blue, cream, cream], 0.96, null)
      for (const x of [-40, -28, 36]) {
        const h = x === -40 ? 36 : 23
        line('M' + x + ' 17V' + (17 - h), pine, 1)
        for (let i = 0; i < 10; i++)
          for (const s of [-1, 1]) {
            const b = i * (h / 12)
            line('M' + x + ' ' + (18 - h + b) + 'l' + s * (b * 0.32 + 1) + ' ' + b * 0.23, pine, 2.6)
          }
      }
      oval(0, 0, 15, 15, wine, 0.88)
      wash('M-4 -8L8 0L-4 8Z', [cream, cream], 1, null)
      c.restore()
      foliage(143, 108, 0.96)
      break
    }
    case 'wish': {
      wash('M38 96Q81 106 128 51L141 76Q99 127 38 96Z', [gold, pale, cream], 0.82, null)
      line('M32 95Q80 117 137 55M58 112Q113 132 146 74', gold, 1.4)
      c.save()
      c.translate(138, 60)
      c.rotate(0.21)
      const points = Array.from({ length: 10 }, (_, i) => {
        const a = (i * TAU) / 10 - Math.PI / 2,
          b = i % 2 ? 19 : 43
        return [Math.cos(a) * b, Math.sin(a) * b]
      })
      wash('M' + points.map((p) => p.join(' ')).join('L') + 'Z', [cream, pale, honey], 0.98, gold)
      for (let i = 0; i < 10; i += 2)
        wash(
          'M0 0L' + points[i].join(' ') + 'L' + points[i + 1].join(' ') + 'Z',
          [pale, honey, gold],
          0.9,
          gold,
        )
      c.restore()
      foliage(146, 113, 0.84)
      star(85, 46, 11)
      star(62, 64, 5)
      star(104, 25, 4)
      break
    }
  }
  star(58, 28, 5.1)
  star(190, 47, 7.2)
  star(41, 72, 7.2)
  star(181, 22, 3.1)
  return paper
}

// A small repeat tile keeps fibre detail sharp on high-DPI displays without
// uploading another large image to the scene.
export function fibreTile() {
  const paper = document.createElement('canvas')
  const c = paper.getContext('2d')!
  paper.width = paper.height = 320
  const noise = rng(1224)
  const pixels = c.createImageData(320, 320)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = noise()
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = n > 0.55 ? 255 : 72
    pixels.data[i + 3] = Math.round(22 * noise() * Math.abs(n - 0.55))
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 1900; i++) {
    const x = noise() * 320,
      y = noise() * 320
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + 1, y + 1, x + 13 * (noise() - 0.5), y + 6 * (noise() - 0.5))
    c.strokeStyle = noise() < 0.62 ? '#5e3a1b16' : '#ffffff55'
    c.lineWidth = 0.65 + noise() * 0.52
    c.stroke()
  }
  return 'url("' + paper.toDataURL('image/png') + '")'
}
