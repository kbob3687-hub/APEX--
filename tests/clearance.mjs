// node tests/clearance.mjs [0|1|2|3]
// Check the generated scene on the CPU, independently of streaming and camera.
// Transparent foliage is checked at the planting point, not at the corners of
// its full alpha card. No claim is made about pixels, shaders or overhangs.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const quality = Number(process.argv[2] ?? 1)
assert.ok([0, 1, 2, 3].includes(quality), 'Choose quality 0 to 3')
const { outputFiles } = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../src/', import.meta.url)),
    contents: [
      "export * as T from 'three'",
      "export { createRoute } from './route.js'",
      "export { createNetwork } from './network.js'",
      "export { landscape, materials } from './land.js'",
      "export { infrastructure } from './works.js'",
      "export { placements } from './formation.js'",
      "export { createGrove } from './grove.js'",
      "export { districts } from './districts.js'",
    ].join('\n'),
  },
  format: 'esm',
  platform: 'node',
  bundle: true,
  write: false,
  loader: { '.glb': 'binary', '.bin': 'binary', '.jpg': 'empty', '.png': 'empty', '.webp': 'empty' },
})
const src = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const { T } = src
// Only the paint functions are stubbed. The production mesh generators, road
// samples and instance matrices run unchanged, using the bundled Three.js.
T.TextureLoader.prototype.load = () => new T.Texture()
const ctx = new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})}, { get: (o, key) => (key in o ? o[key] : () => ctx) })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
const scene = new T.Scene(),
  base = src.createRoute(),
  net = src.createNetwork(base)
const materials = src.materials(quality),
  chunks = src.landscape(scene, base, materials, quality)
src.infrastructure(scene, base, materials, chunks, quality)
src.createGrove(scene, base, quality, false, null, materials.woods.userData.imprint)
src.districts(scene, net, materials, quality, [720, 880, 1150, 1570][quality])
scene.updateMatrixWorld(true)

// Cover the driveable surface by overlapping road-aligned boxes spaced 0.5 m
// apart. Include widened turnouts. Ignore paint, lamp decals and slab joints.
const halfDepth = 0.3,
  floor = 0.08,
  roof = 3,
  grid = new Map()
const bin = (x) => Math.floor(x / 8)
const key = (x, z) => x * 10000 + z
let stations = 0
for (const r of net.roads)
  for (let s = 0; s < r.length; s += 0.5) {
    const p = r.sample(s),
      left = -5.03 - r.widen(s),
      right = 5.03
    const nose = r.exits.some((e) => Math.min(Math.abs(s - e.a), Math.abs(s - e.b)) < 2.7)
    const minX = p.x + Math.min(-left * p.fz, -right * p.fz) - halfDepth
    const maxX = p.x + Math.max(-left * p.fz, -right * p.fz) + halfDepth
    const minZ = p.z + Math.min(left * p.fx, right * p.fx) - halfDepth
    const maxZ = p.z + Math.max(left * p.fx, right * p.fx) + halfDepth
    Object.assign(p, { s, r: r.code, left, right, nose, minX, maxX, minZ, maxZ, seen: -1 })
    for (let x = bin(minX); x <= bin(maxX); x++)
      for (let z = bin(minZ); z <= bin(maxZ); z++) {
        const k = key(x, z)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(p)
      }
    stations++
  }
function local(p, world) {
  const x = world.x - p.x,
    z = world.z - p.z
  const ds = x * p.fx + z * p.fz,
    t = -x * p.fz + z * p.fx
  return [ds, t, world.y - p.y - p.bank * t - p.grade * ds]
}

// Sutherland–Hodgman clipping catches thin rails and vertical walls too.
function clip(polygon, axis, limit, sign) {
  if (!polygon.length) return polygon
  const out = []
  let prev = polygon.at(-1),
    a = sign * (prev[axis] - limit)
  for (const v of polygon) {
    const b = sign * (v[axis] - limit)
    if (a < 0 !== b < 0) {
      const t = a / (a - b)
      out.push(prev.map((x, i) => x + (v[i] - x) * t))
    }
    if (b >= 0) out.push(v)
    prev = v
    a = b
  }
  return out
}
function intersect(p, a, b, c) {
  const u = local(p, a),
    v = local(p, b),
    w = local(p, c)
  if (Math.max(u[2], v[2], w[2]) < floor || Math.min(u[2], v[2], w[2]) > roof) return
  if (Math.max(u[0], v[0], w[0]) < -halfDepth || Math.min(u[0], v[0], w[0]) > halfDepth) return
  if (Math.max(u[1], v[1], w[1]) < p.left || Math.min(u[1], v[1], w[1]) > p.right) return
  let poly = clip(clip([u, v, w], 0, -halfDepth, 1), 0, halfDepth, -1)
  poly = clip(clip(poly, 1, p.left, 1), 1, p.right, -1)
  return clip(clip(poly, 2, floor, 1), 2, roof, -1)
}
const hits = new Map()
function report(p, name, poly) {
  const id = p.r + ' ' + name
  if (!hits.has(id)) hits.set(id, new Map())
  const rows = hits.get(id)
  const data = rows.get(p.s) ?? { min: Infinity, max: -Infinity, h: 0 }
  for (const [, x, h] of poly) {
    data.min = Math.min(data.min, x)
    data.max = Math.max(data.max, x)
    data.h = Math.max(data.h, h)
  }
  rows.set(p.s, data)
}
let total = 0,
  roots = 0
function triangle(name, a, b, c) {
  total++
  const x0 = Math.min(a.x, b.x, c.x),
    x1 = Math.max(a.x, b.x, c.x)
  const z0 = Math.min(a.z, b.z, c.z),
    z1 = Math.max(a.z, b.z, c.z)
  for (let x = bin(x0); x <= bin(x1); x++)
    for (let z = bin(z0); z <= bin(z1); z++) {
      const nearby = grid.get(key(x, z))
      if (!nearby) continue
      for (const p of nearby) {
        if (p.seen === total || x0 > p.maxX || z0 > p.maxZ || x1 < p.minX || z1 < p.minZ) continue
        p.seen = total
        const poly = intersect(p, a, b, c)
        if (!poly?.length) continue
        // Short reflective fence between two lanes at the split itself.
        if (
          p.nose &&
          (name === 'iron' || name === 'zinc' || name === 'fill') &&
          poly.every(([, t]) => t < -5.5 && t > -6.5)
        )
          continue
        report(p, name, poly)
      }
    }
}
function plantingPoints(obj) {
  const matrix = new T.Matrix4(),
    v = new T.Vector3()
  for (let i = 0; i < obj.count; i++) {
    roots++
    obj.getMatrixAt(i, matrix)
    matrix.premultiply(obj.matrixWorld)
    v.setFromMatrixPosition(matrix)
    const nearby = grid.get(key(bin(v.x), bin(v.z))) ?? []
    const height = matrix.elements[5] * (1 + obj.geometry.attributes.rootShift.getY(i))
    for (const p of nearby) {
      const [ds, t, y] = local(p, v)
      if (Math.abs(ds) <= halfDepth && t >= p.left && t <= p.right && y <= roof && y + height >= floor)
        report(p, 'planting', [[ds, t, Math.min(roof, y + height)]])
    }
  }
}
// The LODs share a normalized bounding box. Check its 12 triangles as a
// conservative clearance test independent of which level the camera drew.
const bounds = new T.BoxGeometry(2, 2, 2)
const corners = Array.from({ length: bounds.attributes.position.count }, () => new T.Vector3())
for (const item of src.placements(base)) {
  corners.forEach((v, i) => v.fromBufferAttribute(bounds.attributes.position, i).applyMatrix4(item.mat))
  for (let i = 0; i < bounds.index.count; i += 3)
    triangle('rock hull', ...Array.from({ length: 3 }, (_, j) => corners[bounds.index.getX(i + j)]))
}
scene.traverse((obj) => {
  if (!obj.isMesh) return
  const { geometry: g, material } = obj
  if (obj.isInstancedMesh) {
    if (g.attributes.rootShift) plantingPoints(obj)
    return
  }
  const name = Object.keys(materials).find((k) => materials[k] === material) ?? material.type + '#' + obj.id
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const read = (v, i) =>
    v.fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i) : i).applyMatrix4(obj.matrixWorld)
  const { start, count } = g.drawRange
  const end = Math.min(start + count, g.index?.count ?? g.attributes.position.count)
  for (let i = start; i < end; i += 3) triangle(name, read(a, i), read(b, i + 1), read(c, i + 2))
})
console.log(
  'Quality',
  quality,
  net.roads.map((r) => r.code).join('/'),
  net.total.toFixed(2),
  'm,',
  stations,
  'sections,',
  total,
  'static triangles,',
  roots,
  'plant origins',
)
for (const [id, rows] of hits) {
  let group
  const groups = []
  for (const [s, row] of [...rows].sort(([a], [b]) => a - b)) {
    if (!group || s > group.end + 1) {
      group = { start: s, ...row }
      groups.push(group)
    }
    group.end = s
    group.min = Math.min(group.min, row.min)
    group.max = Math.max(group.max, row.max)
    group.h = Math.max(group.h, row.h)
  }
  for (const g of groups)
    console.error(
      id,
      's',
      g.start,
      g.end,
      'offset',
      g.min.toFixed(2),
      g.max.toFixed(2),
      'height',
      g.h.toFixed(2),
    )
}
assert.ok(total > 0 && stations > 0 && roots > 0)
assert.equal(hits.size, 0, 'Road clearance regression')
console.log('Static and planting clearance OK from', floor, 'to', roof, 'm')
