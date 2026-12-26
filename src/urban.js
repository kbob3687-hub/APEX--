import * as T from 'three'
import { promenade } from './promenade.js'
import { Batch } from './land.js'
import { Parts } from './works.js'
import { random, mix, clamp, sin, cos, PI } from './route.js'

// Build two independent window maps. Lit suites stay fixed as twilight falls.
function facadeMap(night, glass) {
  let size = 768,
    c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d'),
    rand = random(382)
  const fill = (x, y, w, h, col) => {
    g.fillStyle = col
    g.fillRect(x, y, w, h)
  }
  fill(0, 0, size, size, night ? '#030304' : glass ? '#415663' : '#c0b3a2')
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      let x = i * 96,
        y = j * 96,
        lit = rand() > 0.55,
        pad = glass ? 1 : 10,
        v = glass ? 4 : 16
      let a = rand(),
        b = rand(),
        k = rand()
      if (night && !lit) continue
      if (!night) {
        fill(x + pad - 2, y + v - 2, 100 - 2 * pad, 104 - 2 * v, '#242835')
        fill(x + pad + 1, y + 99 - v, 96 - 2 * pad, 5, '#eee1cf')
      }
      let grad = g.createLinearGradient(x, y, x + 45, y + 96)
      grad.addColorStop(0, night ? (b > 0.52 ? '#fdd9a1' : '#ffeccb') : a > 0.4 ? '#91a7aa' : '#5b7582')
      grad.addColorStop(1, night ? (k < 0.4 ? '#ea9560' : '#ccb8a5') : '#253442')
      fill(x + pad, y + v, 96 - pad * 2, 96 - v * 2, grad)
      if (k > 0.42) {
        fill(x + pad, y + v, 96 - pad * 2, 38 * a, night ? '#6c5346' : '#51656f')
        for (let k = 0; k < 38 * a; k += 5) fill(x + pad, y + v + k, 96 - pad * 2, 1, '#0003')
      }
      if (b > 0.6) fill(x + pad, y + v, 15, 96 - v * 2, night ? '#aa764f' : '#9d9fa0')
      fill(x + 47, y + v, 3, 96 - 2 * v, '#222533')
      fill(x + pad, y + v + 14, 96 - pad * 2, 3, '#303639')
      fill(x + 56, y + 77 - v, 17, k * 12, '#11141a66')
    }
  let tex = new T.CanvasTexture(c)
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
const V = (x, y, z) => new T.Vector3(x, y, z)
function brandSheet() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  let g = c.getContext('2d')
  const names = [
    'M A R I N A',
    '岸 边 咖 啡',
    'BELVEDERE',
    '云 港 酒 店',
    'STUDIO  09',
    'CAFFÈ  LUCE',
    '栖 岸 书 屋',
    'O N D A',
  ]
  const colors = ['#935b3b', '#285055', '#3c4752', '#5a3634', '#2e3239', '#9d533e', '#23534a', '#654837']
  for (let i = 0; i < 8; i++) {
    g.fillStyle = colors[i]
    g.fillRect(0, i * 128, 1024, 128)
    g.fillStyle = '#fff1cb'
    g.font = 'bold 74px "Microsoft YaHei",Arial,sans-serif'
    g.textAlign = 'center'
    g.fillText(names[i], 512, i * 128 + 91)
    g.fillRect(28, i * 128 + 9, 968, 2)
    g.fillRect(28, i * 128 + 117, 968, 2)
  }
  const t = new T.CanvasTexture(c)
  t.anisotropy = 8
  t.colorSpace = T.SRGBColorSpace
  return t
}

export function town(scene, net, m, q) {
  const cubes = [false, true].map(
    (glass) =>
      new T.MeshStandardMaterial({
        map: facadeMap(false, glass),
        emissiveMap: facadeMap(true, glass),
        emissive: 0xffe2bf,
        emissiveIntensity: 0.12,
        metalness: glass ? 0.48 : 0.04,
        roughness: glass ? 0.25 : 0.85,
        vertexColors: true,
        side: T.DoubleSide,
      }),
  )
  const facade = [new Batch(), new Batch()],
    stone = new Parts(),
    edge = new Parts(),
    shop = new Batch(),
    rand = random(297)
  const tint = [0xe9dbcb, 0xf5e1c8, 0xad9b8d, 0x859397, 0xc4b1a5, 0xb6aea4, 0xd4d4ce]
  const awning = [0x365745, 0xc26b4d, 0xc1a374, 0x345269, 0x633d3c]
  const city = new T.Group()
  scene.add(city)
  const placed = []
  let shopIndex = 0
  function building(r, s, side, depth, len, floors, g, business = false, far = false) {
    let p = r.sample(s),
      x0 = side * depth,
      H = floors * 3.54 + (business ? 4.3 : 0),
      W = 12 + rand() * 10
    const origin = r.flat(s, x0)
    if (placed.some(([x, z, b]) => Math.hypot(x - origin.x, z - origin.z) < (b + len) * 0.475)) return
    for (let other of net.roads) {
      if (other === r) continue
      if (other.id === 2 || other.id === 3) continue
      for (let k = 0; k < other.length; k += 12) {
        let point = other.sample(k)
        if (Math.hypot(point.x - origin.x, point.z - origin.z) < 38) return
      }
    }
    placed.push([origin.x, origin.z, len])
    function B(x, z, y) {
      return V(origin.x + z * p.fx - x * p.fz, p.y + y, origin.z + z * p.fz + x * p.fx)
    }
    let col = g ? 0x9fb1c3 : tint[Math.floor(rand() * tint.length)]
    let uvX = Math.floor(rand() * 8) / 8,
      uvY = Math.floor(rand() * 8) / 8
    function wall(X, Z, D, L, lo, hi, b, color = col) {
      const corners = [
        [X - D * 0.5, Z - L * 0.5],
        [X + D * 0.5, Z - L * 0.5],
        [X + D * 0.5, Z + L * 0.5],
        [X - D * 0.5, Z + L * 0.5],
      ]
      for (let i = 0; i < 4; i++) {
        let a = corners[i],
          n = corners[(i + 1) % 4],
          base = b.p.length / 3
        for (let j = 0; j < 4; j++) {
          let y = j > 1 ? hi : lo
          b.add(
            B(...(j % 2 ? n : a), y),
            uvX + ((j % 2) * (i % 2 ? L : D)) / 25,
            uvY + y / 28.32,
            color,
            j < 2 ? 0.68 : 1,
          )
        }
        b.strip(base, 2, true)
      }
    }
    wall(side * W * 0.5, 0, W, len, -10, H, facade[g])
    const band = (h, thick, lip, color, shift = 0, scale = 1) =>
      stone.bar(
        B(side * W * 0.5, shift - len * 0.5 * scale - lip, h),
        B(side * W * 0.5, shift + len * 0.5 * scale + lip, h),
        W * scale + lip * 2,
        thick,
        color,
      )
    band(H, 0.54, 0.35, 0xc3bcb4)
    if (g && floors > 9) {
      wall(side * W * 0.5, 0, W * 0.74, len * 0.77, H, H + 7.08, facade[1])
      band(H + 7, 0.39, 0, 0xc0c7cd, 0, 0.77)
    } else band(H + 1.33, 2.6, 0, 0xb4b3b1, 0, 0.43)
    if (far) return
    band(4.25, 0.43, 0.6, 0xd0c9bb)
    if (g) {
      for (let k = -1; k <= 1; k++)
        edge.bar(
          B(-side * 0.19, len * 0.48 * k, -2),
          B(-side * 0.19, len * 0.48 * k, H),
          0.59,
          0.56,
          0x7c8c97,
        )
      for (let j = 1; j < floors / 3; j++) band(j * 3 * 3.54, 0.38, 0.25, 0x89979b)
    } else {
      for (let f = 2; f < floors; f += 2) {
        let y = f * 3.54
        edge.bar(B(-side * 0.63, -len * 0.48, y), B(-side * 0.63, len * 0.48, y), 1.32, 0.25, 0xb9a68f)
        edge.bar(
          B(-side * 1.22, -len * 0.48, y + 0.86),
          B(-side * 1.22, len * 0.48, y + 0.86),
          0.08,
          0.094,
          0x5c6668,
        )
        for (let k = -2; k <= 2; k++)
          edge.bar(
            B(-side * 1.21, k * len * 0.235, y),
            B(-side * 1.21, k * len * 0.235, y + 0.9),
            0.075,
            0.069,
            0x5c6668,
          )
      }
    }
    if (business) {
      let i = (shopIndex++ * 3 + Math.floor(s / 96)) % 8,
        base = shop.p.length / 3
      rand()
      let width = Math.min(len * 0.41, 5.4)
      for (let j = 0; j < 4; j++)
        shop.add(
          B(-side * 0.95, (j % 2 ? 1 : -1) * width * side, j > 1 ? 4.21 : 2.89),
          1 - (j % 2),
          1 - (i + (j > 1 ? 0.02 : 0.98)) / 8,
        )
      shop.strip(base, 2)
      edge.bar(
        B(-side * 1.01, -len * 0.49, 2.76),
        B(-side * 1.01, len * 0.49, 2.76),
        2.25,
        0.15,
        awning[i % 5],
      )
      for (let k = -1; k <= 1; k++)
        stone.bar(
          B(-side * 0.42, k * len * 0.46, -3),
          B(-side * 0.42, k * len * 0.46, 4),
          0.66,
          0.65,
          0xbcb4a4,
        )
    }
  }
  for (let r of [net.roads[1], net.roads[4]]) {
    for (let side of [-1, 1]) {
      for (let s = 193; s < r.length - 170; s += 22 + rand() * 14) {
        if (side < 0 && (r.clearance(s, -9) || (r.id === 4 && s < 390) || rand() > 0.62)) continue
        const high = r.id === 4 || (s > 730 && s < 1020)
        building(
          r,
          s,
          side,
          13.7 + rand() * 4,
          16 + 7 * rand(),
          Math.floor(high ? 8 + rand() * 16 : 3 + rand() * 6),
          high && rand() > 0.25 ? 1 : 0,
          true,
        )
      }
    }
    for (let s = 238; s < r.length - 140; s += 37) {
      building(
        r,
        s,
        1,
        53 + 21 * rand(),
        20 + rand() * 11,
        Math.floor(6 + rand() * 23),
        rand() > 0.22 ? 1 : 0,
        false,
        true,
      )
    }
  }
  // A stepped quay with a stone foundation keeps shop entrances clear of road camber.
  for (let r of [net.roads[1], net.roads[4]]) {
    for (let s = 130; s < r.length - 130; s += 10) {
      for (let side of [-1, 1]) {
        if (side < 0 && r.clearance(s, -10)) continue
        const x = side * (r.id === 4 ? 24 : 33)
        const a = (u, h) => r.flat(s, u, h),
          b = (u, h) => r.flat(s + 10, u, h)
        const l = side * 7
        stone.quad(a(l, -0.47), a(x, -0.47), b(x, -0.47), b(l, -0.47), 0xa89e92, 6, 2)
        stone.quad(a(x, -0.48), a(x, -90), b(x, -90), b(x, -0.48), 0x87796c, 16, 2)
      }
    }
  }
  promenade(city, net, m, q)
  for (let i = 0; i < 2; i++) facade[i].mesh(city, cubes[i], true, true)
  stone.mesh(city, m.cement, true)
  edge.mesh(city, m.iron, q >= 2)
  const sign = new T.MeshBasicMaterial({ map: brandSheet(), side: T.DoubleSide })
  shop.mesh(city, sign, false, false)
  return (day, pos) => {
    city.visible = pos.z < -545 && pos.x < 1540
    for (const f of cubes) f.emissiveIntensity = 0.012 + (1 - day) ** 1.4 * 1.05
  }
}
