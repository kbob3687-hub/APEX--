import * as T from 'three'
export const { sin, cos, abs, min, max, sqrt, PI } = Math,
  TAU = 2 * PI
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a, b, t) => a + (b - a) * t
export function smooth(a, b, v) {
  let u = clamp((v - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function random(seed = 1) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}
export const angle = (a) => Math.atan2(sin(a), cos(a))
function hash(x, z) {
  let u = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801)
  u = Math.imul(u ^ (u >>> 15), 2246822519)
  return ((u ^ (u >>> 13)) >>> 0) / 2147483648 - 1
}
export function noise(x, z) {
  let i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, z - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
// Local east, north, elevation in metres. Clockwise around the headland.
export const nodes = [
  [0, 0, 36],
  [6, 122, 33],
  [60, 286, 32],
  [52, 438, 32],
  [28, 650, 32],
  [13, 824, 34],
  [55, 954, 41],
  [204, 1098, 51],
  [415, 1135, 62],
  [565, 1054, 71],
  [678, 1080, 78],
  [820, 1224, 85],
  [1003, 1250, 94],
  [1162, 1115, 102],
  [1165, 928, 111],
  [1080, 796, 118],
  [1098, 661, 124],
  [1262, 522, 124],
  [1326, 354, 115],
  [1230, 216, 106],
  [1242, 78, 94],
  [1405, -115, 85],
  [1410, -300, 74],
  [1280, -421, 69],
  [1098, -437, 65],
  [959, -571, 58],
  [810, -600, 54],
  [646, -525, 51],
  [513, -546, 48],
  [368, -602, 45],
  [236, -546, 43],
  [118, -360, 40],
  [29, -174, 39],
]
export function createRoute() {
  let pts = nodes.map(([x, n, y]) => new T.Vector3(x, y, -n))
  const track = new T.CatmullRomCurve3(pts, true, 'centripetal')
  track.arcLengthDivisions = nodes.length * 100
  const lengths = track.getLengths(),
    length = track.getLength()
  let anchors = nodes.map((_, i) => lengths[i * 100])
  const count = Math.round(length),
    step = length / count
  const wrap = (s) => ((s % length) + length) % length
  const idx = (i) => (i + count) % count
  const table = Array.from({ length: count }, (_, i) => {
    let p = track.getPointAt(i / count)
    return { x: p.x, y: p.y, z: p.z }
  })
  for (let i = 0; i < count; i++) {
    let a = table[idx(i - 3)],
      b = table[idx(i + 3)],
      v = table[i]
    v.heading = Math.atan2(b.x - a.x, a.z - b.z)
    v.grade = (b.y - a.y) / (6 * step)
  }
  for (let i = 0; i < count; i++) {
    let v = table[i]
    v.curve = angle(table[idx(i + 4)].heading - table[idx(i - 4)].heading) / (8 * step)
    v.bank = -0.06 * Math.tanh(angle(table[idx(i + 25)].heading - table[idx(i - 25)].heading) * 2.6)
  }
  let bridge = [anchors[2] + 41, anchors[5] - 35],
    tunnel = [anchors[30] + 28, anchors[32] + 32]
  const zones = [
    [0, 'coast', '落日岬'],
    [bridge[0], 'bridge', '白帆大桥'],
    [bridge[1], 'coast', '北湾'],
    [anchors[6] + 38, 'forest', '松涛林道'],
    [anchors[12], 'mountain', '云脊山道'],
    [anchors[19], 'forest', '琥珀谷'],
    [anchors[24], 'mountain', '南麓长弯'],
    [anchors[28], 'coast', '望海崖'],
    [tunnel[0], 'tunnel', '岬角隧道'],
    [tunnel[1], 'coast', '落日岬'],
  ]
  function area(s) {
    s = wrap(s)
    for (let i = zones.length - 1; i >= 0; i--) if (s >= zones[i][0]) return zones[i]
    return zones[0]
  }
  function zone(s) {
    return area(s)[1]
  }
  function depth(s) {
    s = wrap(s)
    return min(s - tunnel[0], tunnel[1] - s)
  }
  function sample(s) {
    s = wrap(s)
    let u = s / step,
      i = Math.floor(u),
      a = table[i % count],
      b = table[(i + 1) % count],
      t = u - i
    let heading = a.heading + angle(b.heading - a.heading) * t
    return {
      s,
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      z: mix(a.z, b.z, t),
      heading,
      fx: sin(heading),
      fz: -cos(heading),
      grade: mix(a.grade, b.grade, t),
      curve: mix(a.curve, b.curve, t),
      bank: mix(a.bank, b.bank, t),
      limit: 5.03,
    }
  }
  function point(p, x, h = 0) {
    return new T.Vector3(p.x - p.fz * x, p.y + p.bank * x + h, p.z + p.fx * x)
  }
  function flat(s, x = 0, h = 0) {
    return point(sample(s), x, h)
  }
  function forest(s) {
    s = wrap(s)
    return max(
      smooth(anchors[6] - 35, anchors[7], s) * smooth(anchors[12] + 30, anchors[11], s),
      smooth(anchors[19] - 80, anchors[19] + 45, s) * smooth(anchors[24] + 45, anchors[24] - 75, s),
    )
  }
  function density(s, x) {
    s = wrap(s)
    let f = forest(s),
      u = abs(x)
    if ((s > bridge[0] - 5 && s < bridge[1] + 5) || depth(s) > -4) return 0
    let patch = noise(s * 0.017, u * 0.05) * 0.3 + noise(s * 0.04, u * 0.1) * 0.21
    if (x < 0)
      return (
        clamp(mix(s < anchors[6] || s > anchors[29] ? 0 : 0.14 + patch, 0.88 + patch, f)) * smooth(90, 30, u)
      )
    return clamp(0.4 + patch + f * 0.48) * smooth(105, 56, u)
  }
  function at(s, x) {
    let p = sample(s),
      q = point(p, x),
      u = abs(x) - 6.45
    if (u <= 0) return q
    let n = noise(q.x * 0.027, q.z * 0.027),
      f = noise(q.x * 0.114, q.z * 0.114),
      w = noise(q.x * 0.006, q.z * 0.006)
    let steep = smooth(0.2, 13, u),
      v = forest(s)
    let h =
      steep * (n * min(u * 0.47, 11) + f * min(u * 0.24, 2.5) + w * 0.18 * u) +
      min(1, u * 0.25) * (0.35 * f + 0.46 * n)
    if (x > 0)
      h += u * (0.73 + 0.19 * sin(s * 0.021) - v * 0.48) * (0.26 + 0.74 * steep) + steep * max(0, w) * 19
    else h -= u * mix(s < anchors[6] || s > anchors[30] ? 1.43 : 0.71, 0.16, v) * (0.53 + steep * 0.47)
    let bay = smooth(bridge[0] - 23, bridge[0] + 40, p.s) * smooth(bridge[1] + 23, bridge[1] - 40, p.s)
    q.y += h - bay * (80 + max(0, h))
    return q
  }
  return {
    sample,
    flat,
    point,
    at,
    wrap,
    length,
    anchors,
    zones,
    zone,
    area,
    bridge,
    tunnel,
    depth,
    density,
    forest,
  }
}
