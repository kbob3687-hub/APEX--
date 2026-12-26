import * as T from 'three'
import { clamp, mix, smooth, noise, random, PI, sin, cos, abs, min, max } from './route.js'
import { pavement } from './pavement.js'
import { detritus, fringe, seal, verge } from './verge.js'
import { stoneSurface } from './erosion.js'
import stone from '../assets/rock_face_03_diff_1k.jpg'
import fractures from '../assets/rock_face_03_nor_gl_1k.jpg'
import grass from '../assets/sparse_grass_diff_1k.jpg'
import gravel from '../assets/gravel_road_diff_1k.jpg'
import concrete from '../assets/concrete_wall_004_diff_1k.jpg'

export function texture(url, aniso = 4, linear = false) {
  let t = new T.TextureLoader().load(url)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = aniso
  if (!linear) t.colorSpace = T.SRGBColorSpace
  return t
}
export function materials(quality) {
  const road = pavement(texture, quality)
  const rock = new T.MeshStandardMaterial({
    map: texture(stone),
    normalMap: texture(fractures, 2, true),
    normalScale: new T.Vector2(0.78, 0.78),
    roughness: 0.99,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const land = new T.MeshLambertMaterial({ map: texture(grass), vertexColors: true, side: T.DoubleSide })
  stoneSurface(rock, land.map, quality)
  const shoulder = verge(texture(gravel), road.map, land.map, rock.map, quality)
  const cement = new T.MeshLambertMaterial({
    map: texture(concrete),
    vertexColors: true,
    side: T.DoubleSide,
    emissive: 0x16171e,
  })
  const iron = new T.MeshPhongMaterial({
    color: 0xffffff,
    specular: 0x635445,
    shininess: 24,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const fill = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  return { road, rock, land, shoulder, cement, iron, fill }
}
export class Batch {
  constructor() {
    this.p = []
    this.i = []
    this.uv = []
    this.c = []
  }
  add(v, u, w, col = 0xffffff, k = 1) {
    this.p.push(v.x, v.y, v.z)
    this.uv.push(u, w)
    let c = col.isColor ? col : _color.set(col)
    this.c.push(c.r * k, c.g * k, c.b * k)
  }
  strip(n, r, reverse = false) {
    for (let j = 0; j < r - 1; j++) {
      let a = n + j,
        b = a + r
      if (reverse) this.i.push(a, b, a + 1, a + 1, b, b + 1)
      else this.i.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  mesh(root, mat, cast = false, receive = true) {
    if (!this.i.length) return
    let g = new T.BufferGeometry()
    for (let [a, v, n] of [
      ['position', this.p, 3],
      ['uv', this.uv, 2],
      ['color', this.c, 3],
    ])
      g.setAttribute(a, new T.Float32BufferAttribute(v, n))
    g.setIndex(this.i)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    let m = new T.Mesh(g, mat)
    m.castShadow = cast
    m.receiveShadow = receive
    root.add(m)
    return m
  }
}
const _color = new T.Color()
function stripTerrain(r, mat, start, end, root) {
  let road = new Batch(),
    sides = new Batch(),
    rock = new Batch(),
    land = new Batch()
  let n = Math.ceil((end - start) / 2.5)
  let offsets = [6.43, 7.4, 8.5, 10, 12.2, 15, 19, 24, 31, 40, 51, 64, 78]
  for (let j = 0; j <= n; j++) {
    let s = mix(start, end, j / n),
      p = r.sample(s),
      tr = smooth(-6, 12, r.depth(s)),
      t = r.forest(s)
    let base = road.p.length / 3
    const sealed = seal(r, s),
      left = -fringe(s, -1, sealed),
      right = fringe(s, 1, sealed)
    for (let x of [left, -5.18, -3, 0, 3, 5.18, right]) {
      let k = (1 - 0.31 * smooth(4.95, 5.77, abs(x)))
      road.add(r.point(p, x), x, s - 152, 0xffffff, k)
    }
    if (j) road.strip(base - 7, 7)
    for (let side of [-1, 1]) {
      base = sides.p.length / 3
      const shade = (1 + 0.18 * noise(p.x * 0.38, p.z * 0.38)) * mix(1, 0.42, tr)
      sides.add(r.point(p, side < 0 ? left : right), 5.765 / 3, -sealed, 0xaeafad, shade)
      sides.add(r.point(p, side * 6.43), 6.52 / 3, -sealed, t > 0.45 ? 0xb2b39e : 0xbeb9af, shade)
      if (j) {
        let a = base - 4
        sides.i.push(a, a + 1, base, a + 1, base + 1, base)
      }
    }
    for (let side of [-1, 1]) {
      let b = side < 0 ? land : rock,
        base = b.p.length / 3
      for (let u of offsets) {
        let v = r.at(s, u * side)
        let nn = noise(v.x * 0.052, v.z * 0.052),
          q = noise(v.x * 0.42, v.z * 0.42)
        const tint = side < 0 ? 0xc5c6aa : t > 0.45 ? 0xbabda4 : 0xd4d5d4
        let k = (0.82 + 0.24 * nn + 0.12 * q) * (1 - 0.38 * smooth(9, 6.4, u))
        b.add(v, s / (side > 0 ? 12 : 8), (u * 0.87 + v.y * (side > 0 ? 0.48 : -0.23)) / 9, tint, k)
      }
      if (j) b.strip(base - offsets.length, offsets.length, side < 0)
    }
  }
  road.mesh(root, mat.road)
  detritus(sides, r, start, end, n, mat.shoulder.defines.VERGE_LEVEL)
  sides.mesh(root, mat.shoulder)
  rock.mesh(root, mat.rock, false).userData.hillside = true
  land.mesh(root, mat.land).userData.hillside = true
}
function mountains(scene, r, mat, quality) {
  // Build an inner mountain massif behind the road cuts. Signed nearest
  // centreline distance keeps the surface clear of switchbacks and the bay.
  const samples = []
  for (let s = 0; s < r.length; s += 12) samples.push(r.sample(s))
  const nx = quality > 1 ? 208 : 155,
    nz = quality > 1 ? 234 : 174
  const b = new Batch(),
    rnd = random(504)
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      let x = -120 + (1670 * i) / nx + 4 * rnd(),
        z = -1390 + (2130 * j) / nz + 4 * rnd(),
        best = Infinity,
        p
      for (let q of samples) {
        let d = (q.x - x) ** 2 + (q.z - z) ** 2
        if (d < best) {
          best = d
          p = q
        }
      }
      let u = Math.sqrt(best),
        inside = (x - p.x) * -p.fz + (z - p.z) * p.fx > 0
      let n = noise(x * 0.006, z * 0.006),
        f = noise(x * 0.023, z * 0.023),
        g = noise(x * 0.067, z * 0.067)
      let h =
        p.y -
        35 +
        smooth(22, 80, u) * 51 +
        min(u, 360) * (0.45 + 0.225 * n) +
        min(1, u / 110) * (f * 32 + g * 13 + 42 * n)
      if (!inside || (p.s > r.bridge[0] - 20 && p.s < r.bridge[1] + 20))
        h = mix(-26, h, smooth(85, 222, u) * Number(inside))
      let tint = new T.Color(0x6f7456).lerp(new T.Color(0x98989a), smooth(120, 292, h) + 0.12 * f)
      b.add(new T.Vector3(x, h, z), (x + 0.38 * h) / 38, (z + 0.61 * h) / 37, tint, 0.92 + g * 0.23 + n * 0.1)
    }
  }
  // Relax abrupt ridges where opposite road segments meet.
  for (let pass = 0; pass < 4; pass++) {
    let z = b.p.slice()
    for (let j = 1; j < nz; j++)
      for (let i = 1; i < nx; i++) {
        let c = (i + j * (nx + 1)) * 3 + 1,
          d = (nx + 1) * 3
        if (z[c] > 64) b.p[c] = (z[c] * 3 + z[c - d] + z[c + d] + z[c - 3] + z[c + 3]) / 7
      }
  }
  // Tile the mesh for frustum culling. All draws share a continuous surface,
  // including vertex normals. The full index is retained for forest seeding.
  const tiles = [],
    v = new T.Vector3()
  const spanX = Math.ceil(nx / 4),
    spanZ = Math.ceil(nz / 5)
  for (let z0 = 0; z0 < nz; z0 += spanZ)
    for (let x0 = 0; x0 < nx; x0 += spanX) {
      const box = new T.Box3(),
        start = b.i.length
      for (let j = z0; j <= min(nz, z0 + spanZ); j++)
        for (let i = x0; i <= min(nx, x0 + spanX); i++) {
          const k = j * (nx + 1) + i
          box.expandByPoint(v.fromArray(b.p, k * 3))
          if (j === z0 || i === x0) continue
          const a = k - nx - 2,
            d = k - 1
          b.i.push(a, d, a + 1, a + 1, d, d + 1)
        }
      tiles.push({ start, count: b.i.length - start, sphere: box.getBoundingSphere(new T.Sphere()) })
    }
  const mt = new T.MeshLambertMaterial({ map: mat.rock.map, vertexColors: true, side: T.DoubleSide })
  const massif = b.mesh(scene, mt, false, false)
  massif.name = 'Massif'
  const { normal, color } = massif.geometry.attributes
  const granite = new T.Color(0xa4a5a8),
    shade = new T.Color()
  for (let i = 0; i < normal.count; i++) {
    const { x, y, z } = v.fromArray(b.p, i * 3)
    const gullies = noise(x * 0.037 + y * 0.013, z * 0.031)
    const exposed = smooth(0.79, 0.35, normal.getY(i) + gullies * 0.13)
    shade.fromBufferAttribute(color, i).lerp(granite, 0.68 * exposed)
    shade.multiplyScalar(0.94 + 0.15 * gullies)
    color.setXYZ(i, shade.r, shade.g, shade.b)
  }
  for (const { start, count, sphere } of tiles) {
    const g = start ? new T.BufferGeometry() : massif.geometry
    if (start) {
      for (const key in massif.geometry.attributes) g.setAttribute(key, massif.geometry.attributes[key])
      g.setIndex(massif.geometry.index)
      scene.add(new T.Mesh(g, mt))
    }
    g.setDrawRange(start, count)
    g.boundingSphere = sphere
  }
  const islandMaterial = new T.MeshLambertMaterial({
    map: mat.rock.map,
    vertexColors: true,
    side: T.DoubleSide,
  })
  // Mist settles in coves. Keep the top ridges visible instead of clipping
  // the whole island to one colour at long range in exponential fog.
  for (const m of [islandMaterial]) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 coastWorld;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncoastWorld = position;',
        )
      shader.fragmentShader =
        'varying vec3 coastWorld;\n' +
        shader.fragmentShader.replace(
          '#include <fog_fragment>',
          ` 
       #ifdef USE_FOG
       float heights=clamp((coastWorld.y+3.)*.0065,0.,1.);
       float haze=fogDensity*length(coastWorld-cameraPosition);
       float extinction=exp(-heights*1.07);
       float through=exp(-haze*haze*extinction);
       #ifndef TONE_MAPPING
       through=sqrt(through);
       #endif
       through=max(through,heights*.22*(1.-smoothstep(1250.,2650.,vFogDepth)));
       vec3 hazeColor=fogColor*(1.+.045*exp(-abs(coastWorld.y)*.04)-.065*heights);
       gl_FragColor.rgb=mix(hazeColor,gl_FragColor.rgb,through);
       #endif
       `,
        )
    }
  }
  for (let [x, z, rx, rz, h, tint] of [
    [-670, -870, 335, 423, 82, 0x9b8785],
    [-880, -70, 234, 247, 62, 0x968484],
    [-1310, -325, 627, 540, 115, 0xaa999a],
    [-240, -2180, 638, 340, 216, 0x897f7e],
    [1210, -2520, 1410, 567, 280, 0x887982],
    [2650, -545, 730, 1620, 345, 0x928890],
    [870, 1790, 1425, 666, 268, 0x988690],
    [-900, 1412, 750, 800, 210, 0x8a8182],
    [-253, -473, 76, 117, 22, 0x9c816e],
  ]) {
    // Independent bounds keep islands behind the camera out of the draw.
    const islands = new Batch()
    const rings = quality > 1 ? 26 : 18,
      segments = quality > 1 ? 182 : 112
    const hue = new T.Color(tint).lerp(new T.Color(0x88929a), 0.49)
    for (let j = 0; j <= rings; j++) {
      const base = islands.p.length / 3
      for (let i = 0; i <= segments; i++) {
        const a = (2 * PI * i) / segments,
          d = j / rings
        const rr = d * (1 + 0.13 * sin(a * 5 + x) + 0.097 * cos(a * 7 + z) + 0.041 * cos(a * 13 + x))
        const X = x + cos(a) * rx * rr,
          Z = z + sin(a) * rz * rr
        const fault = noise((X + 0.37 * Z) / 211, Z / 129)
        const spur = 1 - abs(noise(X * 0.009 + fault * 0.23, Z * 0.012))
        const gullies = noise(X * 0.016 + Z * 0.009, Z * 0.022)
        const detail = noise(X * 0.049, Z * 0.04)
        const Y =
          -9 + h * (1 - d ** 1.65) * (0.73 + 0.34 * fault + 0.23 * spur + 0.14 * gullies + 0.068 * detail)
        const light =
          (0.78 + 0.25 * spur + 0.13 * gullies + 0.076 * detail) * (0.53 + 0.47 * smooth(-1, h * 0.29, Y))
        islands.add(v.set(X, Y, Z), (X + 0.68 * Y) / 34, (Z + 0.36 * Y) / 31, hue, light * 2.9)
      }
      if (j) islands.strip(base - segments - 1, segments + 1)
    }
    islands.mesh(scene, islandMaterial, false, false)
  }
}
export function landscape(scene, r, m, quality) {
  mountains(scene, r, m, quality)
  const chunks = [],
    n = Math.ceil(r.length / 185)
  for (let j = 0; j < n; j++) {
    const a = (j * r.length) / n,
      b = ((j + 1) * r.length) / n,
      root = new T.Group()
    scene.add(root)
    stripTerrain(r, m, a, b, root)
    chunks.push({ root, a, b, mid: (a + b) / 2 })
  }
  return chunks
}
