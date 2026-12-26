import * as T from 'three'
import { Batch } from './land.js'
import { Parts } from './works.js'
import { random, cos, sin, PI } from './route.js'

// A curved palm frond is built from a rib and paired, tapering leaflets.
// One shared alpha mask serves every crown, including its sun shadow.
function leafTexture() {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 768
  const g = c.getContext('2d'),
    rand = random(6323)
  for (let side of [-1, 1]) {
    g.translate(192, 0)
    g.scale(side, 1)
    for (let k = 0; k < 94; k++) {
      let v = 0.085 + (0.88 * k) / 94,
        y = v * 768,
        w = 169 * Math.pow(sin(v * PI), 0.51) * (0.72 + 0.26 * rand()),
        rise = 88 * (1 - v) + 18 * rand()
      g.fillStyle = 'hsl(' + (65 + 22 * rand()) + ' 44% ' + (26 + 28 * rand()) + '%)'
      g.beginPath()
      g.moveTo(-1, y)
      g.quadraticCurveTo(w * 0.68, y + rise * 0.29, w, y + rise)
      g.quadraticCurveTo(0.72 * w, y + rise * 0.53, 0, y + 7 + 4 * rand())
      g.fill()
    }
    g.resetTransform()
  }
  g.fillStyle = '#928248'
  g.beginPath()
  g.moveTo(179, 0)
  g.lineTo(192, 768)
  g.lineTo(205, 0)
  g.fill()
  let tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 2
  return tex
}
export function promenade(city, net, m, q) {
  const leaves = new Batch(),
    pots = new Parts(),
    trim = new Parts(),
    rand = random(812)
  for (const r of [net.roads[1], net.roads[4]])
    for (let side of [-1, 1]) {
      let start = r.id === 4 ? 142 : 201
      for (let s = start + side * 5; s < r.length - start; s += 18 + rand() * 8) {
        if (side < 0 && r.clearance(s, -9)) continue
        let x = (8.8 + 0.67 * rand()) * side
        const A = (u, v, h) => r.flat(s + u, x + v, h)
        pots.bar(A(-1.91, 0, 0.37), A(1.91, 0, 0.37), 1.65, 0.54, 0xbda486)
        pots.bar(A(-1.78, 0, 0.66), A(1.78, 0, 0.66), 1.46, 0.13, 0x383a29)
        trim.bar(A(-2.01, 0, 0.57), A(2.01, 0, 0.57), 1.72, 0.085, 0x695344)
        if (rand() < 0.43) {
          for (let k = 0; k < 4; k++)
            trim.bar(A(2.5, k * 0.12 * side, 0.69), A(4.95, k * 0.12 * side, 0.69), 0.105, 0.068, 0xac6636)
          for (let j of [2.8, 4.65]) trim.bar(A(j, 0.18, 0.18), A(j, 0.18, 0.66), 0.11, 0.36, 0x2f3e42)
        }
        const top = 5.39 + rand() * 3.12,
          lean = (rand() - 0.5) * 1.6
        function knot(t) {
          return A(lean * t, 0.38 * Math.sin(t * 2.35), 0.47 + top * t)
        }
        for (let i = 0; i < 12; i++) {
          let w = 0.34 - (0.12 * i) / 12
          trim.bar(knot(i / 12), knot((i + 1) / 12), w, w, i % 3 ? 0x78604a : 0x685241)
        }
        const head = knot(1)
        const n = q >= 2 ? 23 : q ? 17 : 12
        const shift = rand() * PI
        for (let j = 0; j < n; j++) {
          let u = j / n,
            angle = shift + j * 2.4,
            L = 2.21 + rand() * 0.94,
            sag = 1.85 + rand() * 1.3
          const tint = new T.Color().setHSL(0.19 + rand() * 0.07, 0.28, 0.52 + rand() * 0.34)
          let steps = q >= 2 ? 7 : 4
          for (let k = 0; k <= steps; k++) {
            let v = k / steps,
              run = L * v * (0.65 + 0.45 * u),
              rise = (3.3 - u * 2.95) * v - sag * v * v
            let base = leaves.p.length / 3
            for (let side of [-1, 1]) {
              const w = 0.72 * side
              let p = head.clone()
              p.x += cos(angle) * run - sin(angle) * w
              p.z += sin(angle) * run + cos(angle) * w
              p.y += rise + w * 0.24
              leaves.add(p, (side + 1) / 2, 1 - v, tint, 1.55 - 0.66 * u)
            }
            if (k) leaves.strip(base - 2, 2)
          }
        }
      }
    }
  pots.mesh(city, m.cement, true)
  trim.mesh(city, m.iron, true)
  let foliage = new T.MeshLambertMaterial({
    map: leafTexture(),
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.35,
  })
  const crown = leaves.mesh(city, foliage, true)
  crown.name = 'Palms'
}
