import * as T from 'three'
import { random, noise, smooth } from './route.js'

// Narrow untextured blades read clearly at a few metres. The atlas handles
// larger clumps and distant grass, so the blade pass has no alpha overdraw.
function tuft(blades) {
  const g = new T.BufferGeometry(),
    p = [],
    n = [],
    c = [],
    indices = []
  const rng = random(12548),
    normal = new T.Vector3()
  for (let i = 0; i < blades; i++) {
    const angle = i * 2.4 + 1.5 * rng(),
      z = Math.sin(angle),
      x = Math.cos(angle)
    const distance = 0.23 * rng(),
      h = 0.16 + 0.27 * rng() - 0.29 * distance
    const bend = 0.05 + 0.2 * rng(),
      w = 0.005 + rng() * 0.011
    const base = p.length / 3
    normal.set(0.47 * x, 1, 0.47 * z).normalize()
    function vert(r, dy, side, color) {
      p.push(x * r - z * side, h * dy, z * r + x * side)
      n.push(normal.x, normal.y, normal.z)
      c.push(color * (0.83 + 0.22 * dy), color, color * 0.92)
    }
    vert(distance, -0.19, -w, 0.15)
    vert(distance, -0.19, w, 0.15)
    vert(distance + bend * 0.29, 0.65, -w * 0.62, 0.87)
    vert(distance + bend * 0.29, 0.65, w * 0.62, 0.87)
    vert(distance + bend, 1, 0, 1.28)
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  g.setIndex(indices)
  return g
}

export function sedges(quality, forest, route, density, groundPoint) {
  if (!quality) return
  const geometry = tuft([0, 10, 17, 25][quality]),
    distance = [0, 34, 56, 79][quality]
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec3 delta=cameraPosition-instanceMatrix[3].xyz;
       transformed*=1.-smoothstep(${(distance - 14) ** 2}.,${distance ** 2}.,dot(delta,delta));`,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    )
  }
  mat.customProgramCacheKey = () => 'sedge' + quality
  const count = Math.ceil(route.length / 49)
  const length = route.length / count
  const batches = []
  const green = new T.Color(0x748052),
    gold = new T.Color(0xc9aa74)
  const obj = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    ground = new T.Vector3()
  for (let i = 0; i < count; i++) {
    const rng = random(589164 + i * 787),
      rows = []
    for (const side of [-1, 1]) {
      for (let ds = rng(); ds < length; ds += (0.38 + rng() * 0.71) / (0.76 + quality * 0.19)) {
        const s = i * length + ds,
          x = side * (6.79 + 2.72 * rng() ** 1.9)
        if (route.clearance?.(s, x)) continue
        const d = density(s, x)
        const patch = noise(s * 0.122, x * 1.2)
        if (!d || rng() > 0.48 + 0.61 * d + 0.46 * patch) continue
        const size = (0.83 + 0.71 * rng() + patch * 0.43) * (0.88 + 0.14 * noise(s * 0.045, x * 0.1))
        const tint = green.clone().lerp(gold, smooth(-0.32, 0.52, noise(s * 0.084, x * 0.15) - d * 0.36))
        for (let k = 0; k < (quality < 2 ? 3 : 4); k++) {
          if (k === 2 && rng() < 0.31) continue
          const ss = s + k * (rng() - 0.5) * 0.7,
            xx = x + side * (rng() - 0.4) * 0.64
          if (
            Math.abs(xx) < 6.58 ||
            ss < 0 ||
            ss >= route.length ||
            route.clearance?.(ss, xx) ||
            !density(ss, xx)
          )
            continue
          const p = groundPoint(ss, xx)
          if (p.flatness < 0.61 || p.y < 0.4) continue
          p.y -= 0.025
          obj.position.copy(p)
          const w = 0.73 + 0.98 * rng()
          obj.scale.set(w, size * (0.56 + 0.62 * rng()), w)
          ground.set(p.nx, p.flatness, p.nz).lerp(up, 0.19).normalize()
          obj.quaternion.setFromUnitVectors(up, ground)
          obj.rotateY(rng() * 6.28)
          obj.updateMatrix()
          rows.push({ m: obj.matrix.clone(), tint: tint.clone().multiplyScalar(0.51 + 0.73 * rng()) })
        }
      }
    }
    if (!rows.length) continue
    const mesh = new T.InstancedMesh(geometry, mat, rows.length)
    mesh.name = 'Sedge'
    mesh.receiveShadow = true
    rows.forEach((item, i) => {
      mesh.setMatrixAt(i, item.m)
      mesh.setColorAt(i, item.tint)
    })
    mesh.computeBoundingSphere()
    forest.add(mesh)
    batches.push({ mesh, s: (i + 0.5) * length })
  }
  return {
    update(s, dist, eye) {
      for (const row of batches) {
        const bounds = row.mesh.boundingSphere
        row.mesh.visible =
          dist(row.s, s) < length * 0.5 + distance + 9 &&
          (!eye || bounds.center.distanceToSquared(eye) < (bounds.radius + distance) ** 2)
      }
    },
    dispose() {
      mat.dispose()
    },
  }
}
