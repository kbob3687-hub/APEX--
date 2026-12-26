import * as T from 'three'
import { barkScan, nearBranches, crownEnvelope, roundedAtlas } from './foliage.js'
import { sedges } from './sedge.js'
import canopyUrl from '../assets/grove/canopy.webp'
import branchUrl from '../assets/grove/branches.webp'
import tiles from '../assets/grove/tiles.json'
import crowns from '../assets/grove/trees.json'
import { random, noise, smooth } from './route.js'

// Source dimensions in metres are retained through both LODs. The near pass uses
// quantized meshes. Farther out, a root-anchored envelope samples a baked atlas.
const PINE = 'scots-pine',
  PLANE = 'plane-tree',
  BIRCH = 'silver-birch'
const OLIVE = 'olive-tree',
  CYPRESS = 'italian-cypress-mature',
  SPRUCE = 'norway-spruce'
const presets = [
  // canopy draw distance, shrubs, full-geometry distance, lateral range, undergrowth
  [450, 92, 33, 12, 0.6],
  [557, 112, 43, 14, 0.79],
  [870, 215, 85, 20, 1.04],
  [1430, 315, 132, 28, 1.2],
]
function loadMap(url) {
  const tex = new T.TextureLoader().load(url)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 2
  return tex
}
function readMesh(name) {
  const [v, i] = crowns[name]
  const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer
  const m = new Int16Array(decode(v)),
    data = new Float32Array(m.length)
  for (let j = 0; j < m.length; j++) data[j] = m[j] / (j % 11 < 3 ? 1024 : 30000)
  const geo = new T.BufferGeometry(),
    buf = new T.InterleavedBuffer(data, 11)
  for (const [key, n, k] of [
    ['position', 3, 0],
    ['normal', 3, 3],
    ['uv', 2, 6],
    ['color', 3, 8],
  ])
    geo.setAttribute(key, new T.InterleavedBufferAttribute(buf, n, k))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(decode(i)), 1))
  geo.computeBoundingSphere()
  return geo
}
// Roads share the same texture objects and immutable interleaved vertex data.
// Per-instance buffers are private because their LOD swaps differ by road.
const shared = new WeakMap()
function library(scene) {
  let ref = shared.get(scene)
  if (!ref) {
    ref = { atlas: loadMap(canopyUrl), twigs: loadMap(branchUrl), bark: barkScan(), meshes: {}, users: 0 }
    shared.set(scene, ref)
  }
  ref.users++
  return ref
}
function cloneCrown(ref, name, capacity) {
  const source = ref.meshes[name] ?? (ref.meshes[name] = readMesh(name))
  const g = new T.BufferGeometry()
  for (const attr in source.attributes) g.setAttribute(attr, source.attributes[attr])
  g.setIndex(source.index)
  g.boundingSphere = source.boundingSphere.clone()
  g.setAttribute(
    'treeMix',
    new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage),
  )
  return g
}
// The same screen-space pattern in both LODs makes the change gradual,
// including the shadow pass. Fully replaced cards collapse to one point.
function treeTransition(shader, card) {
  shader.vertexShader =
    'attribute float treeMix; varying float lodMix;\n' +
    shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nlodMix = treeMix;')
  shader.fragmentShader =
    'varying float lodMix;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
       if(lodMix>0. && lodMix<1.){
         #ifdef ALPHA_TO_COVERAGE
           diffuseColor.a*=${card ? '1.-smoothstep(.3,1.,lodMix)' : 'smoothstep(0.,.7,lodMix)'};
         #else
         // A slight overlap covers gaps between the two different silhouettes.
         vec3 p = fract(floor(gl_FragCoord.xyx) * vec3(.1031,.1030,.0973));
         p += dot(p,p.yzx+33.33);
         float threshold=fract((p.x+p.y)*p.z);
         if (${card ? 'threshold < smoothstep(.27,1.,lodMix)' : 'threshold >= smoothstep(0.,.73,lodMix)'}) discard;
         #endif
       }`,
    )
}
function patchCards(shader) {
  treeTransition(shader, true)
  roundedAtlas(shader)
}
// Sample the same two triangles as each land.js strip cell, even on crags where
// interpolating a height function at the root would put it above the drawn mesh.
function plantingSurface(route, branch) {
  const ocean = branch && route.type === 'ocean'
  const section = ocean ? 160 : route.length / Math.ceil(route.length / (branch ? 170 : 185))
  const subdivisions = Math.ceil(section / (branch ? 2 : 2.5))
  const step = section / subdivisions
  const farBank = subdivisions + 1
  const grid = branch
    ? [6.52, 7.8, 9, 11, 15, 21, 29, 41, 58]
    : [6.43, 7.4, 8.5, 10, 12.2, 15, 19, 24, 31, 40, 51, 64, 78]
  const points = []
  function vertex(i, j, side) {
    const key = (i * grid.length + j) * 2 + (side > 0 ? 1 : 0)
    const s = ocean && i >= farBank ? route.length - section + (i - farBank) * step : i * step
    return points[key] ?? (points[key] = route.at(s, grid[j] * side))
  }
  const right = new T.Vector3(),
    along = new T.Vector3(),
    normal = new T.Vector3()
  return (s, x) => {
    const side = Math.sign(x),
      u = Math.abs(x),
      row = ocean && s > route.length * 0.5 ? (s - route.length + section) / step + farBank : s / step,
      i = Math.floor(row)
    let j = 0
    while (j < grid.length - 2 && u > grid[j + 1]) j++
    const a = (u - grid[j]) / (grid[j + 1] - grid[j]),
      b = row - i
    const start = a + b <= 1
    const root = vertex(start ? i : i + 1, start ? j : j + 1, side)
    right.subVectors(vertex(i, j + 1, side), root)
    along.subVectors(vertex(i + 1, j, side), root)
    normal.crossVectors(right, along).normalize()
    const p = root
      .clone()
      .addScaledVector(right, start ? a : 1 - b)
      .addScaledVector(along, start ? b : 1 - a)
    p.flatness = Math.abs(normal.y)
    p.nx = normal.y < 0 ? -normal.x : normal.x
    p.nz = normal.y < 0 ? -normal.z : normal.z
    return p
  }
}
// Regenerate distant stands from the actual mountain triangles. This also
// follows changes to the shape and resolution of the central ridge.
function seedHighlands(mesh, route, quality) {
  if (!mesh?.geometry.index) return []
  const { index, attributes } = mesh.geometry
  const rng = random(80351),
    bins = new Map(),
    roads = new Set()
  const density = [0.52, 0.72, 0.9, 1][quality] / 145
  // Broad exclusion near the track. The road-facing 78 m strip has its own forest.
  for (let s = 0; s < route.length; s += 17) {
    const p = route.sample(s),
      x = Math.floor(p.x / 25),
      z = Math.floor(p.z / 25)
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) if (i * i + j * j <= 10) roads.add((x + i) * 10000 + z + j)
  }
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    ab = a.clone(),
    ac = a.clone(),
    normal = a.clone()
  mesh.updateWorldMatrix(true, false)
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(attributes.position, index.getX(i)).applyMatrix4(mesh.matrixWorld)
    b.fromBufferAttribute(attributes.position, index.getX(i + 1)).applyMatrix4(mesh.matrixWorld)
    c.fromBufferAttribute(attributes.position, index.getX(i + 2)).applyMatrix4(mesh.matrixWorld)
    const x = (a.x + b.x + c.x) / 3,
      y = (a.y + b.y + c.y) / 3,
      z = (a.z + b.z + c.z) / 3
    if (y < 45 || y > 360 || roads.has(Math.floor(x / 25) * 10000 + Math.floor(z / 25))) continue
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    normal.crossVectors(ab, ac)
    const area = Math.abs(normal.y) * 0.5,
      flatness = Math.abs(normal.normalize().y)
    const canopy = 0.57 + noise(x * 0.009, z * 0.009) * 0.93 + noise(x * 0.028, z * 0.028) * 0.39
    const weight = smooth(0.36, 0.8, flatness) * smooth(340, 210, y) * smooth(45, 94, y) * Math.max(0, canopy)
    const count = Math.floor(area * weight * density + rng())
    for (let j = 0; j < count; j++) {
      const u = Math.sqrt(rng()),
        v = rng()
      const p = a
        .clone()
        .addScaledVector(ab, u * (1 - v))
        .addScaledVector(ac, u * v)
      const key = Math.floor(p.x / 520) * 100 + Math.floor(p.z / 530)
      if (!bins.has(key)) bins.set(key, [])
      const pine = noise(x * 0.014, z * 0.014) * 0.17
      const r = rng() + pine,
        type = r < 0.44 ? SPRUCE : r < 0.63 ? PINE + '1' : r < 0.79 ? PINE : PLANE
      const scale = (0.53 + 0.61 * rng()) * (1 - 0.32 * smooth(220, 350, y))
      p.y -= 1.3
      const gain = (type === SPRUCE ? 1.85 : 1.14) * (0.75 + 0.46 * rng())
      bins.get(key).push({
        type,
        s: 0,
        x: 150,
        p,
        scale,
        width: 0.91 + rng() * 0.46,
        yaw: rng() * Math.PI * 2,
        tint: new T.Color(gain * 1.04, gain * 0.99, gain * 1.11),
      })
    }
  }
  return bins.values()
}
// Fold a soft contact shadow into the existing terrain colours. This also
// grounds shrubs outside the small area covered by the dynamic sun shadow.
function woodlandShade(scene) {
  const bins = new Map(),
    segments = []
  scene.traverse((mesh) => {
    if (!mesh.userData.hillside) return
    const { position, color } = mesh.geometry.attributes
    const shade = new Float32Array(position.count)
    segments.push({ color, shade })
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i),
        y = position.getY(i)
      const k = Math.floor(x / 8) * 4096 + Math.floor(z / 8)
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k).push({ x, y, z, shade, i })
    }
  })
  return {
    root(p, height) {
      if (height < 1.4) return
      const x = Math.floor(p.x / 8),
        z = Math.floor(p.z / 8)
      const radius = Math.min(7.5, 1.9 + 0.33 * height)
      const power = height < 5 ? 0.45 : 0.58
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = z - 1; j <= z + 1; j++) {
          const cells = bins.get(i * 4096 + j)
          if (!cells) continue
          for (const v of cells) {
            const f = 1 - ((v.x - p.x) ** 2 + (v.z - p.z) ** 2 + 0.48 * (v.y - p.y) ** 2) / (radius * radius)
            if (f > 0) v.shade[v.i] = Math.max(v.shade[v.i], f * f * power)
          }
        }
    },
    bake() {
      for (const { color, shade } of segments) {
        for (let i = 0; i < shade.length; i++) {
          const dark = 1 - shade[i]
          color.setXYZ(
            i,
            color.getX(i) * dark,
            color.getY(i) * dark,
            color.getZ(i) * (dark + 0.15 * shade[i]),
          )
        }
        color.needsUpdate = true
      }
      bins.clear()
      segments.length = 0
    },
  }
}
export function createVerge(scene, route, quality = 1) {
  return createGrove(scene, route, quality, true)
}
export function createGrove(scene, route, quality = 1, branch = false) {
  const [far, near, replace, edge, fill] = presets[quality]
  const groundPoint = plantingSurface(route, branch)
  const shade = branch ? null : woodlandShade(scene)

  const ref = library(scene)
  const { atlas, twigs } = ref
  const canopy = new T.MeshLambertMaterial({
    map: atlas,
    alphaTest: quality ? 0.23 : 0.29,
    alphaToCoverage: quality > 1,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const depth = new T.MeshDepthMaterial({
    map: atlas,
    alphaTest: 0.32,
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
  })
  canopy.onBeforeCompile = depth.onBeforeCompile = patchCards
  const woody = new T.MeshLambertMaterial({
    map: twigs,
    alphaTest: quality ? 0.28 : 0.35,
    alphaToCoverage: quality > 0,
    side: T.DoubleSide,
    vertexColors: true,
  })
  const woodShadow = new T.MeshDepthMaterial({
    map: twigs,
    alphaTest: 0.35,
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
  })
  woodShadow.onBeforeCompile = (shader) => treeTransition(shader, false)
  woody.onBeforeCompile = (shader) => {
    treeTransition(shader, false)
    nearBranches(shader, ref.bark)
  }
  const forest = new T.Group()
  forest.name = branch ? 'BranchGrove' : 'Grove'
  scene.add(forest)
  const groups = [],
    trees = {},
    cross = crownEnvelope(quality)
  const obj = new T.Object3D(),
    color = new T.Color()
  function crownBatch(name) {
    if (trees[name]) return trees[name]
    const capacity = branch ? 72 : 160
    const mesh = new T.InstancedMesh(cloneCrown(ref, name, capacity), woody, capacity)
    mesh.renderOrder = 2
    mesh.customDepthMaterial = woodShadow
    mesh.count = 0
    mesh.name = name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    forest.add(mesh)
    return (trees[name] = mesh)
  }
  const sectors = Math.ceil(route.length / 108),
    span = route.length / sectors
  const dist = (a, b) => {
    const d = Math.abs(a - b)
    return branch ? d : Math.min(d, route.length - d)
  }
  const wrap = branch ? (s) => s : (s) => ((s % route.length) + route.length) % route.length
  function density(s, x) {
    if (branch && (s < 0 || s > route.length)) return 0
    if (branch && route.type === 'city' && (route.urban?.(s - 2.25) || route.urban?.(s + 2.25))) return 0
    return route.density(s, x)
  }
  function addBatch(rows, center, ground, ridge = false) {
    if (!rows.length) return
    const g = cross.clone(),
      mesh = new T.InstancedMesh(g, canopy, rows.length)
    const plots = new Float32Array(rows.length * 4),
      shift = new Float32Array(rows.length * 2)
    const swaps = []
    rows.forEach(({ type, s, x, p, scale, width, yaw, tint }, k) => {
      const [u, v, w, h, W, H, cx, cy] = tiles[type]
      plots.set([u / 2048, 1 - (v + h) / 2048, w / 2048, h / 2048], k * 4)
      shift.set([cx / W, cy / H - 0.5], k * 2)
      obj.position.copy(p)
      obj.rotation.set(0, yaw, 0)
      obj.scale.set(W * scale * width, H * scale, W * scale * width)
      obj.updateMatrix()
      mesh.setMatrixAt(k, obj.matrix)
      mesh.setColorAt(k, tint)
      if (crowns[type] && Math.abs(x) < edge) {
        const tree = crownBatch(type)
        obj.scale.set(scale * width, scale, scale * width)
        obj.rotation.set(0.032 * Math.sin(yaw * 5), yaw, 0.048 * Math.cos(yaw * 3), 'YXZ')
        obj.updateMatrix()
        const sphere = tree.geometry.boundingSphere.clone().applyMatrix4(obj.matrix)
        sphere.radius += 1.1
        swaps.push({ s, k, p, type, model: obj.matrix.clone(), sphere, fade: 0, tint })
      }
    })
    g.setAttribute(
      'treeMix',
      new T.InstancedBufferAttribute(new Float32Array(rows.length), 1).setUsage(T.DynamicDrawUsage),
    )
    g.setAttribute('plot', new T.InstancedBufferAttribute(plots, 4))
    g.setAttribute('rootShift', new T.InstancedBufferAttribute(shift, 2))
    mesh.customDepthMaterial = depth
    mesh.castShadow = !ridge && (!ground || quality >= 2)
    mesh.receiveShadow = !ridge && (ground || quality >= 1)
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius += 8
    mesh.renderOrder = ridge ? 5 : ground ? 3 : 4
    mesh.name = ridge ? 'Highland' : ground ? 'Verge' : 'Canopy'
    forest.add(mesh)
    if (!ridge) groups.push({ mesh, center, ground, swaps })
  }

  // Stable seeds per biome strip preserve the major landmarks when quality changes.
  for (let sector = 0; sector < sectors; sector++) {
    const start = span * sector,
      center = start + span * 0.5,
      stands = [],
      verge = []
    for (const side of [-1, 1]) {
      let rng = random(76305 + sector * 1111 + side * 750)
      const pick = (lo, hi) => lo + (hi - lo) * rng()
      function plant(rows, type, s, x, scale, width, bright = 1) {
        if (route.clearance?.(s, x) || (branch && (s < 0 || s > route.length))) return
        const p = groundPoint(s, x)
        if (p.y < 0.55 || p.flatness < (rows === verge ? 0.67 : 0.31)) return
        const H = tiles[type][5] * scale
        const slope = 1 - p.flatness
        if (H < 5 && slope > 0.48 && type !== 'juniper-shrub') return
        if (rows !== verge) shade?.root(p, H)
        p.y -= Math.min(1.64, H * (0.072 + 0.22 * slope)) + (rows === verge ? 0.04 : H < 5 ? 0.13 : 0.16)
        const gain =
          pick(0.86, 1.16) * bright * (H > 5 ? 1 : 0.84) * (0.95 + 0.17 * noise(s * 0.041, x * 0.13))
        const autumn =
          pick(0.83, 1.19) + 0.19 * noise(s * 0.064, x * 0.14) + (route.zone?.(s) === 'coast' ? 0.24 : 0)
        rows.push({
          type,
          s,
          x,
          p,
          scale,
          width,
          yaw: pick(-Math.PI, Math.PI),
          tint: new T.Color(gain * autumn * 1.06, gain * 0.94, gain * pick(0.84, 1.02)),
        })
      }

      // Tall foreground silhouettes and mixed stands. Avoid the compressed
      // inside of tight turns where equal longitudinal steps would stack trunks.
      for (const [a, b, step] of branch
        ? [
            [8.95, 13.8, 9.4],
            [13.8, 18, 8.1],
          ]
        : [
            [8.6, 14, 8.2],
            [14, 23, 7.1],
            [23, 35, 6.3],
            [35, 52, 5.3],
            [52, 73, 5.9],
          ]) {
        for (let t = step * rng(); t < span; t += step * pick(0.83, 1.2)) {
          const s = wrap(start + t),
            x = pick(a, b) * side,
            r = density(s, x)
          if (!r || rng() > r * (a < 14 ? 1.24 : 1.1)) continue
          const curve = branch ? 0 : route.sample(s).curve
          if (curve * x > 0.77 || rng() < curve * x * 0.63) continue
          const zone = route.zone?.(s) || 'coast',
            hot = zone === 'coast',
            high = zone === 'mountain'
          const v = rng(),
            mix = noise(s * 0.02, x * 0.029)
          let type
          if (hot) {
            type = v < 0.115 ? CYPRESS : v < 0.42 ? OLIVE : v < 0.94 ? PINE : 'umbrella-acacia'
          } else if (high) {
            type = v < 0.045 ? CYPRESS : v < 0.42 ? SPRUCE : v < 0.74 ? PINE : v < 0.85 ? BIRCH : PLANE
          } else {
            type =
              v < 0.36 + mix * 0.23 ? PINE : v < 0.56 ? PLANE : v < 0.61 ? BIRCH : v < 0.96 ? SPRUCE : CYPRESS
            if (a < 14 && v < 0.19) type = PLANE
          }
          // Keep the drooping birch and broad canopy in the middle stand.
          // At the exposed cut, upright pines give the neighbouring trunks
          // space and admit irregular shafts of light along the verge.
          if (a < 14 && (type === SPRUCE || type === BIRCH || type === CYPRESS)) type = PINE
          if (a >= 14 && type === PLANE && mix < 0.18) type = SPRUCE
          if (a < 14 && type === PLANE && (mix < -0.08 || hot)) type = PINE
          if (a < 14 && type === OLIVE) type = PINE
          if (a < 23 && type === 'umbrella-acacia') type = CYPRESS
          if (type === PINE && a >= 23 && rng() < 0.54) type = PINE + '1'
          const scale =
            type === OLIVE
              ? pick(0.62, 1.23)
              : type === CYPRESS
                ? pick(0.48, 0.94)
                : type === PLANE
                  ? pick(0.64, 1.02)
                  : pick(0.6, 1.06)
          const width =
            type === CYPRESS ? pick(0.75, 1.17) : type === PLANE ? pick(0.73, 1.02) : pick(0.84, 1.21)
          plant(
            stands,
            type,
            s,
            x,
            scale,
            width,
            type === SPRUCE || type === CYPRESS ? 1.67 : type.startsWith(PINE) ? 1.32 : 1.04,
          )
        }
      }
      // Lower stands of firs on the lee side mask the settlement below.
      if (side < 0 && !branch) {
        rng = random(56287 + sector * 37)
        for (let t = rng() * 6; t < span; t += pick(4, 8)) {
          const s = wrap(start + t),
            x = -pick(17, 31)
          if (route.zone(s) !== 'forest' || !density(s, x) || route.sample(s).curve * x > 0.71) continue
          plant(stands, SPRUCE, s, x, pick(0.71, 1.24), pick(0.94, 1.29), 1.58)
        }
      }
      // Small colonies on the uphill cuts break up the long exposed rock face.
      rng = random(32984 + sector * 283 + side * 674)
      if (side > 0 && !branch)
        for (let t = rng() * 8; t < span; t += pick(7, 14)) {
          const q = start + t,
            z = route.zone(q),
            forest = z === 'forest'
          if (z === 'bridge' || z === 'tunnel' || (z === 'coast' && rng() < 0.53)) continue
          const x0 = pick(23, 67),
            n = forest ? 11 : 8
          const species = rng() < 0.42 ? SPRUCE : rng() < 0.72 ? PINE : PLANE
          for (let j = 0; j < n; j++) {
            const s = wrap(q + pick(-12, 12)),
              x = Math.max(18, Math.min(75, x0 + pick(-11, 11)))
            if (route.sample(s).curve * x > 0.72 || !route.density(s, x)) continue
            const type = rng() < 0.57 ? species : rng() < 0.48 ? PINE + '1' : rng() < 0.51 ? SPRUCE : OLIVE
            const scale = pick(0.55, 1.02) * (forest && type.startsWith(PINE) ? 1.24 : 1)
            plant(stands, type, s, x, scale, pick(0.88, 1.31), type === SPRUCE ? 1.5 : 1.14)
          }
        }
      rng = random(42800 + sector * 1471 + side * 5132)
      for (let t = rng() * 2; t < span; t += pick(1.5, 3.7)) {
        const s = wrap(start + t),
          x = side * pick(8.5, branch ? 16.5 : 22),
          d = density(s, x)
        if (!d || rng() > 0.3 + d) continue
        const r = rng(),
          type = r < 0.16 ? 'juniper-shrub' : r < 0.78 ? 'hazel-shrub' : r < 0.89 ? 'young-spruce' : OLIVE
        plant(
          stands,
          type,
          s,
          x,
          type === 'hazel-shrub' || type === OLIVE ? pick(0.29, 0.63) : pick(0.45, 1.18),
          pick(0.8, 1.39),
          type === 'juniper-shrub' ? 0.91 : 1.06,
        )
      }
      rng = random(52781 + sector * 541 + side * 218)
      for (let t = rng(); t < span; t += pick(0.39, 1.4) / fill) {
        const s = wrap(start + t),
          x = side * pick(7.45, 11.8),
          d = density(s, x)
        if (!d || rng() > 0.44 + d * 0.87) continue
        const patch = noise(s * 0.056, x * 0.12)
        const n = 2 + Math.floor(3 * rng())
        for (let j = 0; j < n; j++) {
          const q = wrap(s + pick(-0.85, 0.85)),
            dx = side * (7.28 + Math.abs(Math.abs(x) + pick(-1.38, 1.38) - 7.28))
          if (!density(q, dx)) continue
          const type =
            j === 0 && rng() < 0.21
              ? 'hazel-shrub'
              : j === 1 && patch < -0.4 && rng() < 0.48
                ? 'lavender-clump'
                : j === 2 && patch < -0.081
                  ? 'wildflower-patch'
                  : j !== 0 && patch > 0.26
                    ? 'red-oat-grass-clump'
                    : 'meadow-grass-patch'
          const scale =
            type === 'hazel-shrub'
              ? pick(0.19, 0.39)
              : type === 'red-oat-grass-clump'
                ? pick(0.48, 1.04)
                : pick(0.42, 1.1)
          const gain = type === 'lavender-clump' ? 0.71 : type === 'red-oat-grass-clump' ? 0.84 : 1.09
          plant(verge, type, q, dx, scale, pick(0.88, 1.58), gain)
        }
      }
    }
    addBatch(stands, center, false)
    addBatch(verge, center, true)
  }
  if (!branch)
    for (const rows of seedHighlands(scene.getObjectByName('Massif'), route, quality))
      addBatch(rows, 0, false, true)
  shade?.bake()
  const grass = sedges(quality, forest, route, density, groundPoint)
  const frustum = new T.Frustum(),
    clip = new T.Matrix4(),
    eye = new T.Vector3()
  function update(s, illumination = 1, camera) {
    s = wrap(s)
    if (camera) {
      camera.updateMatrixWorld()
      eye.setFromMatrixPosition(camera.matrixWorld)
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
    }
    grass?.update(s, dist, camera && eye)
    for (const name in trees) trees[name].count = 0
    for (const group of groups) {
      const { mesh, center, ground, swaps } = group
      const d = dist(center, s) - span * 0.5
      // Route distance is approximate on parallel or split roads. Also test
      // actual distance to avoid submitting expensive nearby LODs in other valleys.
      const reach = ground ? near : far
      const bounds = mesh.boundingSphere
      mesh.visible =
        d < reach && (!camera || bounds.center.distanceToSquared(eye) < (reach + bounds.radius) ** 2)
      if (!swaps.length || ((d > replace || !mesh.visible) && !group.active)) continue
      group.active = false
      const weights = mesh.geometry.attributes.treeMix
      for (const row of swaps) {
        const batch = trees[row.type]
        const delta = Math.max(dist(row.s, s), camera ? row.p.distanceTo(eye) - 4 : 0)
        let fade = smooth(replace, replace - 10, delta)
        if (fade && camera && !frustum.intersectsSphere(row.sphere)) {
          // Keep the closest rear trees for shadows and reflective paint.
          fade *= quality > 1 ? smooth(19, 10, delta) : smooth(10, 4, delta)
        }
        if (batch.count >= batch.instanceMatrix.count) fade = 0
        if (row.fade !== fade) {
          weights.setX(row.k, fade)
          weights.needsUpdate = true
          row.fade = fade
        }
        if (fade === 0) continue
        group.active = true
        batch.setMatrixAt(batch.count, row.model)
        batch.setColorAt(batch.count, color.copy(row.tint).multiplyScalar(1.09))
        batch.geometry.attributes.treeMix.setX(batch.count, fade)
        batch.count++
      }
    }
    for (const name in trees) {
      const m = trees[name]
      m.visible = m.count > 0
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
        m.geometry.attributes.treeMix.needsUpdate = true
      }
    }
  }
  function dispose() {
    scene.remove(forest)
    grass?.dispose()
    for (const mesh of forest.children) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    for (const m of [canopy, depth, woody, woodShadow, cross]) m.dispose()
    if (--ref.users === 0) {
      atlas.dispose()
      twigs.dispose()
      for (const map of ref.bark) map.dispose()
      for (const g of Object.values(ref.meshes)) g.dispose()
      shared.delete(scene)
    }
  }
  update(0)
  return { update, dispose }
}
