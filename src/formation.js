import {bakedSurface} from './baked.js'
import * as T from 'three'
import { random, noise } from './route.js'
import slopeFit from '../assets/cycles/slope.json'
import tint0 from '../assets/cycles/stone0_base.png'
import normal0 from '../assets/cycles/stone0_nra.png'
import piece00 from '../assets/cliffs/rock_09_far.bin'
import piece01 from '../assets/cliffs/rock_09_edge.bin'
import piece02 from '../assets/cliffs/rock_09_near.bin'
import piece03 from '../assets/cliffs/rock_09_hero.bin'
import tint1 from '../assets/cycles/stone1_base.png'
import normal1 from '../assets/cycles/stone1_nra.png'
import piece10 from '../assets/cliffs/coast_land_rocks_03_far.bin'
import piece11 from '../assets/cliffs/coast_land_rocks_03_edge.bin'
import piece12 from '../assets/cliffs/coast_land_rocks_03_near.bin'
import piece13 from '../assets/cliffs/coast_land_rocks_03_hero.bin'
import tint2 from '../assets/cycles/stone2_base.png'
import normal2 from '../assets/cycles/stone2_nra.png'
import piece20 from '../assets/cliffs/coastal_cliff_02_far.bin'
import piece21 from '../assets/cliffs/coastal_cliff_02_edge.bin'
import piece22 from '../assets/cliffs/coastal_cliff_02_near.bin'
import piece23 from '../assets/cliffs/coastal_cliff_02_hero.bin'
const surfaces = [
  [tint0, normal0, piece00, piece01, piece02, piece03],
  [tint1, normal1, piece10, piece11, piece12, piece13],
  [tint2, normal2, piece20, piece21, piece22, piece23],
]
// Blender exports positions in a unit box, split only for actual UV seams.
function geometry(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset)
  const n = view.getUint32(0, true),
    k = view.getUint32(4, true)
  const verts = new T.InterleavedBuffer(new Float32Array(bytes.buffer, bytes.byteOffset + 8, 8 * n), 8)
  const g = new T.BufferGeometry()
  for (const [attr, stride, start] of [
    ['position', 3, 0],
    ['normal', 3, 3],
    ['uv', 2, 6],
  ])
    g.setAttribute(attr, new T.InterleavedBufferAttribute(verts, stride, start))
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, bytes.byteOffset + 8 + n * 32, k), 1))
  return g
}
export function placements(r, fit = slopeFit, foreshore=[], viaduct=null) {
  const rng = random(7181),
    all = []
  function place(kind, p, x, y, z, angle, tilt = 0, tone = 1, station = null) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(tilt, angle, (rng() - 0.5) * 0.14, 'YXZ'))
    const mat = new T.Matrix4().compose(p, q, new T.Vector3(x, y, z))
    const tint = (kind===0?new T.Color(.86,1.04,1.25):kind===1?new T.Color(.87,1.0,1.18):
       new T.Color(1.08,1.014,.972)).multiplyScalar(tone*(.82+rng()*.29))
    // Keep the random stream stable even for buried groups that were pruned.
    // Offline terrain fitting uses the strip mesh and the exported scan.
    if (station !== null && fit) {
      const lift=fit[Math.round(station*100)]
      if(lift===null)return
      if(lift){
        p.y+=lift[0]*.001
        q.fromArray(lift,1).normalize()
        mat.compose(p,q,new T.Vector3(x,y,z))
      }
    }
    all.push({ kind, mat, tint, p, station, scale: Math.max(x, y, z), radius: Math.hypot(x, y, z) })
  }
  for (let s = 0; s < r.length; s += 3.6 + rng() * 5.1) {
    const t = r.sample(s),
      f = r.forest(s),
      angle = -t.heading
    if (r.depth(s) > -12 || (s > r.bridge[0] - 32 && s < r.bridge[1] + 32)) continue
    // Seam lines carry along each cut. Support broad ledges with smaller spalls.
    const bed = noise(s * 0.021, 4.78) + rng() * 0.42
    if (bed > -0.16 + f * 0.34 && r.at(s, 14).y > t.y + 3.25) {
      const x = 3.6 + 6 * rng(),
        z = x * (0.21 + 0.1 * rng()),
        y = x * (0.31 + 0.16 * rng()) * (1 - 0.4 * f)
      const offset = 8.27 + z + 1.12 * rng()
      const p = r.at(s, offset)
      p.y = Math.min(p.y - y * (0.34 + 0.16 * rng()), r.at(s, offset - z * 0.84).y + y * 0.46, t.y + y + 1)
      place(2, p, x, y, z, angle - Math.PI / 2 + (rng() - 0.5) * 0.12, -0.18 - rng() * 0.18, 0.93)
    }
    if (rng() > 0.2 + f * 0.22) {
      const a = 1.7 + 3.6 * rng(),
        b = a * (0.49 + rng() * 0.33)
      const p = r.at(s, 7.45 + b + a * 0.23 + rng() * 2)
      p.y = Math.min(p.y - a * 0.12, r.at(s, 7.55).y + 0.06 * a)
      place(
        1,
        p,
        a,
        a * (0.22 + rng() * 0.22),
        b,
        angle + Math.PI / 2 + (rng() - 0.5) * 0.43,
        0.12 + rng() * 0.3,
        1, s,
      )
    }
    if (rng() > 0.36) {
      const a = 0.19 + rng() ** 2 * 1.22
      for (let j = 0; j < 3; j++) {
        const z = a * (j ? 0.13 + 0.53 * rng() : 1)
        const p = r.at(s + rng() * 3, 6.93 + z * 1.5 + rng() * 1.5)
        p.y -= 0.19 * z
        place(0, p, z * 0.82, z * (0.33 + 0.45 * rng()), z, angle + rng() * 6.28, 0.12 - rng() * 0.25)
      }
    }
    if (t.y < 76 && r.zone(s) === 'coast' && !r.clearance(s, -9) && rng() > 0.32) {
      let w = 4 + 4 * rng(),
        p = r.at(s, -(w + 9 + rng() * 6))
      p.y -= w * 0.53
      place(1, p, w, w * 0.42, w * 0.72, angle + 1.55, -0.43, 1.28)
    }
  }
  for (let i = 0; i < 67; i++) {
    const angle = (2 * Math.PI * i) / 67,
      d = 0.71 + rng() * 0.27
    const p = new T.Vector3(-253 + 76 * Math.cos(angle) * d, -0.8, -473 + 117 * Math.sin(angle) * d)
    const a = 2 + 12 * rng() ** 2
    place(i % 5 ? 1 : 2, p, a, a * (0.24 + 0.27 * rng()), a * 0.57, angle + rng() * 0.62, 0.08, 1.22)
  }
  // Eroded granite outcrops break up the regular bridge-foot profile.
  // Keep the upper extent below the deck and behind the shoulder.
  if(viaduct){
    const n=viaduct
    for(const dir of [-1,1]){
      for(let i=0;i<63;i++){
        const x=(i%10-5.42)*7.4+2.74*rng()
        const row=Math.floor(i/10)
        const z=1.9+row*3.83+2.48*rng()+5*noise(x*.079,dir)
        const s=dir>0?160+z:n.length-160-z
        const p=n.flat(s,x)
        const plane=p.y
        const w=4.75+3.424*rng()
        const h=5.4+5.5*rng()
        p.y-=4.65+row*6.13+.33*Math.abs(x)+3.44*rng()
        p.y=Math.min(p.y,plane-h*1.37-1.9)
        place(i%5<3?2:1,p,w,h,w*.78,rng()*6.28,(rng()-.5)*.49,.99)
      }
    }
  }
  for(const [X,Z] of foreshore){
    const a=rng()*Math.PI*2
    const size=3.38+12*rng()**2
    const n=1+Math.floor(rng()*3)
    for(let i=0;i<n;i++){
      const sc=size*(i?.29+.31*rng():1)
      const p=new T.Vector3(X+i*size*(rng()-.44),-sc*.11,Z+i*size*(rng()-.44))
      place((i+Math.floor(3*rng()))%3,p,sc,.297*sc+sc*.23*rng(),sc*.74,a+.43*i,-.14+rng()*.47,1.25)
    }
  }
  return all
}
export function formation(scene, r, q, shore,viaduct) {
  const list = placements(r,slopeFit,shore,viaduct)
  const batches = surfaces.map(([tex, nor, ...arrays], i) => {
    const rock=bakedSurface('stone'+i,tex,nor,{rough:1.,strength:[.64,.75,.79][i],ao:.71,
      baseMean:.083,roughMean:.806,aniso:q>1?8:4})
    // The far silhouette uses a single texture read. Mid and near pieces
    // retain the full projected channels, including on integrated graphics.
    const horizon=q<2?new T.MeshStandardMaterial({map:rock.map,roughness:.88,side:T.DoubleSide}):rock
    return arrays.map((bytes, level) => {
      if(level>q+1 && !(q===1&&i>0)) return null
      const mesh = new T.InstancedMesh(geometry(bytes), level===0?horizon:rock, 384)
      mesh.name = 'Coastal scan ' + i + ' L' + level
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.castShadow = level > 0
      mesh.receiveShadow = true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0, new T.Color())
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
      scene.add(mesh)
      return mesh
    })
  })
  const flat = batches.flat().filter(Boolean)
  const frustum = new T.Frustum(),
    proj = new T.Matrix4(),
    sph = new T.Sphere()
  return (cam) => {
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const mesh of flat) mesh.count = 0
    for (const item of list) {
      const { p, radius, kind, scale, mat, tint } = item
      const dist = cam.position.distanceToSquared(p)
      if (dist > (q > 1 ? 1150 : 630) ** 2) continue
      // The uphill scan is mostly embedded. Preserve close-ups but avoid
      // budgeting a full block of stone for a small sliver on the hillside.
      const exposed = item.station===null ? scale : scale*.76
      const size = exposed / Math.max(1, Math.sqrt(dist) - radius * 0.5)
      if (size < [0.019, 0.014, 0.005, 0.003][q]) continue
      if (dist > 32 ** 2 && !frustum.intersectsSphere(sph.set(p, radius + 3))) continue
      const level =
        (q > 1 && size > (q === 3 ? 0.23 : 0.41)) || (q===1 && kind>0 && size>.84 && dist<25**2)
          ? 3
          : q > 0 && size > (q === 3 ? 0.074 : q === 2 ? 0.12 : 0.255)
            ? 2
            : size > (q > 1 ? 0.026 : 0.071)
              ? 1
              : 0
      const m = batches[kind][level]
      if (m.count >= m.instanceMatrix.count) continue
      m.setMatrixAt(m.count, mat)
      m.setColorAt(m.count++, tint)
    }
    for (const m of flat) {
      m.visible = m.count > 0
      if (!m.visible) continue
      for (const v of [m.instanceMatrix, m.instanceColor]) {
        v.clearUpdateRanges()
        v.addUpdateRange(0, m.count * v.itemSize)
        v.needsUpdate = true
      }
    }
  }
}

