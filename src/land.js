import {embankment,cutSurface} from './roadcut.js'
import {fieldSamples} from './strata.js'
import {floorMaterial} from './woodland.js'
import {massGrid,islandGrid} from './topography.js'
import * as T from 'three'
import { clamp, mix, smooth, noise, PI, sin, cos, abs, min, max } from './route.js'
import { distanceMesh } from './scenery.js'
import { outcrops,reliefTile } from './uplands.js'
import { islands as archipelago } from './islets.js'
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
  const woods=floorMaterial(rock,land.map,quality)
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
  const strata=fieldSamples(),bank=embankment(strata,rock,land,quality)
  return { strata, bank, road, rock, woods, land, shoulder, cement, iron, fill }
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
function stripTerrain(r, mat, start, end, root, quality) {
  let road = new Batch(),
    sides = new Batch(),
    rock = new Batch(),
    cliff = new Batch(),
    land = new Batch()
  let n = Math.ceil((end - start) / 2.5)
  // The forest planting surface ends at 78 m. Below that edge continue
  // the actual profile to the sea instead of leaving the mesh suspended.
  const feet=[0,.154,.334,.51,.674,.813,.927,1]
  const forest=[]
  let offsets = [6.43, 7.4, 8.5, 10, 12.2, 15, 19, 24, 31, 40, 51, 64, 78]
  for (let j = 0; j <= n; j++) {
    let s = mix(start, end, j / n),
      p = r.sample(s),
      tr = smooth(-6, 12, r.depth(s)),
      t = r.forest(s)
    forest.push(t)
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
      const outer=side<0
      let b = outer ? land : rock,
        base = b.p.length / 3
      for (let u of offsets) {
        let v = r.at(s, u * side)
        let nn = noise(v.x * 0.052, v.z * 0.052),
          q = noise(v.x * 0.42, v.z * 0.42)
        const tint = side < 0 ? 0xc5c6aa : t > 0.45 ? 0xbabda4 : 0xd4d5d4
        let k = (0.82 + 0.24 * nn + 0.12 * q) * (1 - 0.38 * smooth(9, 6.4, u))
        b.add(v, s / (side > 0 ? 12 : 8), (u * 0.87 + v.y * (side > 0 ? 0.48 : -0.23)) / 9, tint, k)
      }
      if (j) b.strip(base - offsets.length, offsets.length, outer)
      if(outer){
        const edge=r.at(s,-78)
        const first=cliff.p.length/3
        const run=19+11*noise(edge.x*.017,edge.z*.022)+min(max(0,edge.y)*.143,7.2)
        for(const f of feet){
          const stone=noise(edge.x*.174+3*f,edge.z*.148+f)
          const slip=(run+3.64*stone)*f
          const v=edge.clone()
          v.x+=p.fz*slip; v.z-=p.fx*slip
          v.y=mix(v.y,min(-7.5,edge.y-8),f)+Math.sin(f*PI)*stone*4.37
          cliff.add(v,s/9,v.y/11,0xd2d4c4,.94+.17*stone)
        }
        if(j)cliff.strip(first-feet.length,feet.length,true)
      }
    }
  }
  road.mesh(root, mat.road)
  detritus(sides, r, start, end, n, mat.shoulder.defines.VERGE_LEVEL)
  sides.mesh(root, mat.shoulder)
  const rugged=end>4310&&start<5400||start<940||end>r.length-200
  const covered=forest.some(v=>v>.007)
  for(const bank of [rock,land]){
    if(!covered&&bank===rock&&!(start>r.bridge[0]&&end<r.bridge[1])){
      cutSurface(r,start,end,rock,root,mat.bank,quality)
      continue
    }
    const o=bank.mesh(root,covered?mat.woods:bank===rock||rugged?mat.rock:mat.land)
    o.userData.hillside=true
    if(!covered)continue
    const bio=[]
    for(let j=0;j<forest.length;j++){
      for(const x of offsets){
        // Wet leaves, stones and small gaps around the shoulder.
        const pocket=.94+.127*noise(j*.073+start,x*.156)
        bio.push(clamp(forest[j]*pocket*smooth(6.51,7.33,x)),
            mix(start,end,j/n)/6144,.5+(bank===rock?x:-x)/160)
      }
    }
    o.geometry.setAttribute('biome',new T.Float32BufferAttribute(bio,3))
  }
  const lip=cliff.mesh(root,mat.rock)
  lip.name='Tidal rim'
  lip.geometry.computeBoundingBox()
  lip.visible=lip.geometry.boundingBox.max.y>-.15
}
function mountains(scene, r, mat, quality) {
  // The offline field follows the five road alignments. Keeping the mesh
  // coarse is safe because its metric, higher-resolution normal field still
  // receives the moving sun on the same surface.
  const tile=reliefTile(0)
  const b=new Batch()
  const {nx,nz}=massGrid(tile,quality,(x,y,z)=>{
    b.add(new T.Vector3(x,y,z),tile.u(x),tile.v(z),0xe6e6dd,.76+.11*noise(x*.015,z*.013))
  })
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
      tiles.push({ x0,z0,start, count: b.i.length - start, sphere: box.getBoundingSphere(new T.Sphere()) })
    }
  const mt=outcrops(mat.rock,mat.land,quality,mat.strata)
  const massif=b.mesh(scene,mt,false,false)
  massif.name='Massif'
  massif.userData.topography=0
  for (const { start, count, sphere, x0, z0 } of tiles) {
    const g = start ? new T.BufferGeometry() : massif.geometry
    const ridge=start?new T.Mesh(g,mt):massif
    if (start) {
      for (const key in massif.geometry.attributes) g.setAttribute(key, massif.geometry.attributes[key])
      g.setIndex(massif.geometry.index)
      ridge.name='Inland ridge'
      scene.add(ridge)
    }
    g.setDrawRange(start, count)
    g.boundingSphere = sphere
    if(quality<3)distanceMesh(ridge,min(nx-x0,spanX),min(nz-z0,spanZ),nx+1,z0*(nx+1)+x0,quality?2:3,true)
  }
  // All islands keep fixed contours, so trees never jump from one
  // triangle to another as the player crosses the strait.
  for(let k=0;k<=archipelago.length;k++) {
    const tile=reliefTile(k+1),islands=new Batch()
    const hue=new T.Color(archipelago[k]?.[5]??0x818375).lerp(new T.Color(0xe2e6eb),.83)
    const {nx:w,nz:d,index:cliffs}=islandGrid(tile,k,quality,(X,Y,Z)=>{
      islands.add(v.set(X,Y,Z),tile.u(X),tile.v(Z),hue,.81+.096*noise(X*.017,Z*.012))
    })
    if(cliffs)islands.i=cliffs
    else for(let j=0;j<d;j++)islands.strip(j*(w+1),w+1,true)
    const island=islands.mesh(scene,mt,false,false)
    // All positions (including the seabed) contributed to the original
    // vertex normals. Now exclude only faces completely below the opaque
    // ocean and fit the culling volume to the surviving visual surface.
    const g=island.geometry,bounds=new T.Box3(),indices=[]
    const p=g.attributes.position,index=g.index.array
    for(let j=0;j<index.length;j+=3){
      const a=index[j],b=index[j+1],c=index[j+2]
      if(Math.max(p.getY(a),p.getY(b),p.getY(c))<-.4)continue
      indices.push(a,b,c)
      bounds.expandByPoint(v.fromBufferAttribute(p,a))
      bounds.expandByPoint(v.fromBufferAttribute(p,b))
      bounds.expandByPoint(v.fromBufferAttribute(p,c))
    }
    g.setIndex(indices)
    g.boundingBox=bounds
    bounds.getBoundingSphere(g.boundingSphere)
    island.name='Offshore island'
    if(k===archipelago.length){
      // Each sector keeps the shared normal field and full index buffer so
      // the habitat pass can sample the unbroken terrain once.
      const bins=Array.from({length:12},()=>({box:new T.Box3(),i:[]}))
      for(let j=0;j<indices.length;j+=3){
        const id=indices[j]
        const bin=bins[Math.min(2,Math.floor(id%(w+1)*3/w))+3*Math.min(3,Math.floor(Math.floor(id/(w+1))*4/d))]
        for(let m=0;m<3;m++){
          bin.i.push(indices[j+m])
          bin.box.expandByPoint(v.fromBufferAttribute(p,indices[j+m]))
        }
      }
      g.setIndex(bins.flatMap(b=>b.i))
      let offset=0
      for(const {i,box} of bins){
        if(!i.length)continue
        const tile=offset?new T.Mesh(new T.BufferGeometry(),mt):island
        if(offset){
          for(const [key,a] of Object.entries(g.attributes))tile.geometry.setAttribute(key,a)
          tile.geometry.setIndex(g.index)
          tile.name='Inland ridge'
          scene.add(tile)
        }
        tile.geometry.setDrawRange(offset,i.length)
        tile.geometry.boundingSphere=box.getBoundingSphere(new T.Sphere())
        tile.geometry.boundingBox=box
        offset+=i.length
      }
    }
    island.userData.topography=k+1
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
    stripTerrain(r, m, a, b, root, quality)
    chunks.push({ root, a, b, mid: (a + b) / 2 })
  }
  return chunks
}
