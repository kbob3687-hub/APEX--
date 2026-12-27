import { reliefTile,ridgeFog } from './uplands.js'
import * as T from 'three'
import { barkScan, nearBranches, crownEnvelope, roundedAtlas } from './foliage.js'
import { undergrowth } from './bracken.js'
import { sedges } from './sedge.js'
import nursery from '../assets/grove/nursery.bin'
import sprays from '../assets/grove/sprays.webp'
import canopyUrl from '../assets/grove/silva.webp'
import visibility from '../assets/grove/bent.png'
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
const header=new DataView(nursery.buffer,nursery.byteOffset).getUint32(0,true)
const specimens=JSON.parse(new TextDecoder().decode(nursery.subarray(4,4+header)))
const greens=new Set(['hazel-shrub','juniper-shrub','young-spruce'])
const blades=new Set(['meadow-grass-patch','lavender-clump','red-oat-grass-clump','wildflower-patch'])
function readMesh(name) {
  let m,index
  if(name.startsWith('close/')){
    const [start,n,count]=specimens[name.slice(6)]
    const offset=nursery.byteOffset+4+header+start*2
    m=new Int16Array(nursery.buffer,offset,n*11)
    index=new Uint16Array(nursery.buffer,offset+n*22,count)
  }else{
    const [v,i]=crowns[name]
    const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
    m=new Int16Array(decode(v))
    index=new Uint16Array(decode(i))
  }
  const data=new Float32Array(m.length)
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
  geo.setIndex(new T.BufferAttribute(index,1))
  geo.computeBoundingSphere()
  return geo
}
// Roads share the same texture objects and immutable interleaved vertex data.
// Per-instance buffers are private because their LOD swaps differ by road.
const shared = new WeakMap()
function library(scene) {
  let ref = shared.get(scene)
  if (!ref) {
    const moment=new T.TextureLoader().load(visibility)
    moment.anisotropy=2
    moment.colorSpace=T.NoColorSpace
    moment.name='Canopy · direction & sky access'
    ref = { moment, wind:{value:new T.Vector4()}, sprays:loadMap(sprays), atlas: loadMap(canopyUrl), twigs: loadMap(branchUrl), bark: barkScan(), meshes: {}, users: 0 }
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
// One advected gust field, used in the visible and depth programs. The
// camera can turn and the impostor can rotate without moving the root.
// t is simulation time: photo accumulation and pause freeze the same leaves.
export function windField(scene){return shared.get(scene)?.wind??{value:new T.Vector4()}}
export function windAt(scene,t,rain,p){
  const v=shared.get(scene)?.wind
  if(v)v.value.set(t,.36+1.16*rain,p.x,p.z)
}
function breeze(shader,wind){
  shader.uniforms.windFront=wind
  shader.vertexShader='uniform vec4 windFront;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
    vec2 rootXZ=instanceMatrix[3].xz;
    vec2 dx=rootXZ-windFront.zw;
    float range=1.-smoothstep(3900.,23872.,dot(dx,dx));
    if(range>0.){
      float h=max(0.,transformed.y*instanceMatrix[1].y);
      float phase=dot(rootXZ,vec2(.127,-.076))-windFront.x*1.742;
      vec2 leaf=(mat3(instanceMatrix)*transformed).xz;
      float carrier=.66+.31*sin(phase*.497)+.195*sin(.976*phase+dot(leaf,vec2(.61,.43)));
      float flutter=sin(phase*1.711+dot(leaf,vec2(1.96,-1.43))+.764*h);
      float power=range*windFront.y*smoothstep(.021,.69,h)*(.051+.0094*min(h,19.));
      vec2 shift=power*(vec2(.79,-.58)*carrier+vec2(.64,.189)*flutter*.417);
      // Convert a displacement in metres through the nonuniform instance scale.
      vec2 vx=instanceMatrix[0].xz,vz=instanceMatrix[2].xz;
      transformed.x+=dot(vx,shift)/max(.005,dot(vx,vx));
      transformed.z+=dot(vz,shift)/max(.005,dot(vz,vz));
    }
    #include <project_vertex>
    `)
}
function treeTransition(shader,card,wind) {
  breeze(shader,wind)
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
function patchCards(shader,ref) {
  treeTransition(shader,true,ref.wind)
  roundedAtlas(shader,ref.moment)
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
    const ledge=x>0&&route.cutPoint?.(s,x)
    if(ledge)return ledge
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
function seedHighlands(mesh, route, quality, island=false) {
  if (!mesh?.geometry.index) return []
  const { index, attributes } = mesh.geometry
  const tile=reliefTile(mesh.userData.topography)
  const rng = random(80351),
    bins = new Map(),
    roads = new Set()
  const density = island?[.39,.61,.93,1.26][quality]/54:[.39,.58,.84,1.08][quality]/104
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
    if(island){
      const dx=Math.max(0,Math.abs(x-857)-877),dz=Math.max(0,Math.abs(z+407)-1253)
      if(y<9||y>280||dx*dx+dz*dz>[742,951,1268,1621][quality]**2)continue
    }else if (y < 45 || y > 360 || roads.has(Math.floor(x / 25) * 10000 + Math.floor(z / 25))) continue
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    normal.crossVectors(ab, ac)
    const area = Math.abs(normal.y) * 0.5,
      flatness = Math.abs(normal.normalize().y)
    const growth=tile.habitat(x,z)
    const stand=smooth(.184,.91,growth+.147*noise(x*.024,z*.026))
    const weight=smooth(.4,.868,flatness)*smooth(341,195,y)*smooth(island?5:37,island?19:77,y)*stand
    const count = Math.floor(area * weight * density + rng())
    for (let j = 0; j < count; j++) {
      const u = Math.sqrt(rng()),
        v = rng()
      const p = a
        .clone()
        .addScaledVector(ab, u * (1 - v))
        .addScaledVector(ac, u * v)
      if(island&&p.y<7)continue
      const key = Math.floor(p.x / 520) * 100 + Math.floor(p.z / 530)
      if (!bins.has(key)) bins.set(key, [])
      const pine = noise(x * 0.014, z * 0.014) * 0.17
      const r = rng() + pine,
        type = r < 0.44 ? SPRUCE : r < 0.63 ? PINE + '1' : r < 0.79 ? PINE : PLANE
      const scale = (0.471 + 0.538 * rng()) * (1 - 0.32 * smooth(220, 350, y))
      p.y -= island?1.881:1.21
      const gain = (type === SPRUCE ? 1.85 : 1.14) * (0.75 + 0.46 * rng())
      bins.get(key).push({
        type,
        s: 0,
        x: 150,
        p,
        scale,
        width: (island?1.356:1.09) + rng() * .416,
        yaw: rng() * Math.PI * 2,
        tint: new T.Color(gain * .74, gain * .819, gain * .835),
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
export function createGrove(scene, route, quality = 1, branch = false, garden = null, imprint = null) {
  const [far, near, replace, edge, fill] = garden ? [[272,76,20,12,0],[376,95,29,12,0],[515,144,52,12,0],[700,214,86,12,0]][quality] : presets[quality]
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
  canopy.onBeforeCompile = depth.onBeforeCompile = s=>patchCards(s,ref)
  const skyline=canopy.clone()
  skyline.alphaToCoverage=quality>0
  skyline.alphaTest=quality?.224:.273
  skyline.onBeforeCompile=shader=>{
    patchCards(shader,ref)
    shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',ridgeFog)
  }
  skyline.customProgramCacheKey=()=>'silva-crown'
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
  woodShadow.onBeforeCompile = (shader) => treeTransition(shader,false,ref.wind)
  woody.onBeforeCompile = (shader) => {
    treeTransition(shader,false,ref.wind)
    nearBranches(shader, ref.bark)
  }
  // The new atlas contains leaf cards only. Negative U denotes solid
  // bark or a tapered blade. Use that convention for the depth pass too.
  const botanical=woody.clone(),leafDepth=woodShadow.clone()
  leafDepth.map=botanical.map=ref.sprays
  botanical.customProgramCacheKey=()=> 'botanical'
  botanical.onBeforeCompile=s=>{
    treeTransition(s,false,ref.wind)
    nearBranches(s,ref.bark,true)
  }
  leafDepth.customProgramCacheKey=()=> 'botanical-depth'
  leafDepth.onBeforeCompile=s=>{
    treeTransition(s,false,ref.wind)
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      'if(vMapUv.x>=0.)diffuseColor.a*=texture2D(map,vMapUv).a;')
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
    const compact=blades.has(name)||greens.has(name)
    const prepared=compact||quality>=2
    const key=prepared?'close/'+name:name
    const capacity=compact?(branch?140:320):branch?72:160
    const mesh = new T.InstancedMesh(cloneCrown(ref,key,capacity),prepared?botanical:woody,capacity)
    mesh.renderOrder = 2
    mesh.customDepthMaterial = prepared?leafDepth:woodShadow
    mesh.count = 0
    mesh.name = name
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow=true
    mesh.castShadow=quality>1||!compact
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
      mesh = new T.InstancedMesh(g,ridge?skyline:canopy,rows.length)
    const plots = new Float32Array(rows.length * 4),
      gradients=new Int16Array(rows.length*2),
      shift = new Float32Array(rows.length * 2)
    const swaps = []
    rows.forEach(({ type, s, x, p, scale, width, yaw, tint }, k) => {
      const [u, v, w, h, W, H, cx, cy] = tiles[type]
      plots.set([u / 2048, 1 - (v + h) / 2048, w / 2048, h / 2048], k * 4)
      shift.set([cx / W, cy / H - 0.5], k * 2)
      // The middle of a tuft is embedded in the ground. Also fit the left
      // and right edges of its card to the local tangent plane in the shader.
      if(H*scale<4.9&&p.flatness>.39){
        const bend=-15400*smooth(4.9,1.17,H*scale)/p.flatness
        gradients[2*k]=Math.max(-32767,Math.min(32767,Math.round(bend*p.nx)))
        gradients[2*k+1]=Math.max(-32767,Math.min(32767,Math.round(bend*p.nz)))
      }
      obj.position.copy(p)
      obj.rotation.set(0, yaw, 0)
      obj.scale.set(W * scale * width, H * scale, W * scale * width)
      obj.updateMatrix()
      mesh.setMatrixAt(k, obj.matrix)
      mesh.setColorAt(k, tint)
      const herb=blades.has(type),shrub=greens.has(type)
      const eligible=quality>=2?specimens[type]:crowns[type]||quality&&(herb||shrub)
      if(eligible&&Math.abs(x)<edge+(herb||shrub?3:0)){
        const reach=herb?[0,13.7,21,33][quality]:shrub?[0,18.6,35,49][quality]:replace
        const tree = crownBatch(type)
        obj.scale.set(scale * width, scale, scale * width)
        obj.rotation.set(0.032 * Math.sin(yaw * 5), yaw, 0.048 * Math.cos(yaw * 3), 'YXZ')
        obj.updateMatrix()
        if(herb&&p.flatness>.45){
          // Keep blades upright. Shear the root plane itself, in the same
          // world-space tangent plane used by the previous projection.
          const e=obj.matrix.elements
          e[1]=-(p.nx*e[0]+p.nz*e[2])/p.flatness
          e[9]=-(p.nx*e[8]+p.nz*e[10])/p.flatness
          e[13]+=.027+scale*H*(.046+.22*(1-p.flatness))
        }
        const sphere = tree.geometry.boundingSphere.clone().applyMatrix4(obj.matrix)
        sphere.radius += 1.1
        swaps.push({ s,k,p,type,model:obj.matrix.clone(),sphere,fade:0,tint,reach,compact:herb||shrub })
      }
    })
    g.setAttribute(
      'treeMix',
      new T.InstancedBufferAttribute(new Float32Array(rows.length), 1).setUsage(T.DynamicDrawUsage),
    )
    g.setAttribute('soilGradient',new T.InstancedBufferAttribute(gradients,2,true))
    g.setAttribute('plot', new T.InstancedBufferAttribute(plots, 4))
    g.setAttribute('rootShift', new T.InstancedBufferAttribute(shift, 2))
    mesh.customDepthMaterial = depth
    mesh.castShadow = !ridge && (!ground || quality >= 2)
    mesh.receiveShadow = !ridge && (ground || quality >= 1)
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius += 8
    mesh.renderOrder = ridge ? 5 : ground ? 3 : 4
    if (garden && !ground) mesh.layers.enable(2)
    mesh.name = ridge ? 'Highland' : ground ? 'Verge' : 'Canopy'
    forest.add(mesh)
    groups.push({ mesh, center, ground, swaps, ridge })
  }

  if(garden){
    // The same terrain LOD is evaluated in world distance across side streets.
    for(const block of garden){
      addBatch(block.crowns,0,false)
      addBatch(block.shrubs,0,true)
    }
  }
  // Stable seeds per biome strip preserve the major landmarks when quality changes.
  if(!garden) for (let sector = 0; sector < sectors; sector++) {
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
        else imprint?.(s,x,H)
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
          tint: new T.Color(gain * (type.startsWith(PINE)?.703+.169*autumn:autumn*1.02),
            gain * (type.startsWith(PINE)?1.028:.94),gain*pick(.828,1.02)),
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
      // Coppices and spruce regeneration under gaps in the forest canopy.
      // These never need the full mesh. One existing verge draw per sector.
      if(!branch){
        rng=random(22581+sector*2233+side*392)
        for(let t=rng();t<span;t+=pick(.9,2.96)){
          const spot=start+t, off=pick(12.4,side>0?48:27)
          if(route.forest(spot)<rng()*.91+.068)continue
          const k=noise(spot*.092,off*.082)
          if(k<-.33)continue
          const rich=pick(.66,1.08)
          const n=2+Math.floor(rng()*4)
          for(let j=0;j<n;j++){
            const s=wrap(spot+pick(-4.21,4.21)), x=side*Math.max(10.58,off+pick(-4.2,4.2))
            if(route.sample(s).curve*x>.72||!density(s,x))continue
            const type=k>.18&&rng()<.34?'young-spruce':rng()<.64?'hazel-shrub':'juniper-shrub'
            plant(verge,type,s,x,(type==='hazel-shrub'?pick(.19,.6):pick(.41,1.31))*rich,pick(.82,1.42),pick(.72,1.08))
          }
        }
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
  if(!branch){
    for(const o of scene.children){
      if(o.name!=='Offshore island')continue
      for(const rows of seedHighlands(o,route,quality,true))addBatch(rows,0,false,'islet')
    }
  }
  shade?.bake()
  const ferns = branch||garden?null:undergrowth(forest,route,groundPoint,quality,imprint)
  const grass = garden?null:sedges(quality, forest, route, density, groundPoint)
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
    if(camera)ferns?.update(s,frustum,eye)
    grass?.update(s, dist, camera && eye)
    for (const name in trees) trees[name].count = 0
    for (const group of groups) {
      const { mesh, center, ground, swaps } = group
      const d = group.ridge?0:dist(center, s) - span * 0.5
      // Route distance is approximate on parallel or split roads. Also test
      // actual distance to avoid submitting expensive nearby LODs in other valleys.
      const reach = group.ridge?[688,971,1266,1760][quality]:ground ? near : far
      const bounds = mesh.boundingSphere
      mesh.visible =
        d < reach && (!camera || bounds.center.distanceToSquared(eye) < (reach + bounds.radius) ** 2)
      if (!swaps.length || ((d > replace || !mesh.visible) && !group.active)) continue
      group.active = false
      const weights = mesh.geometry.attributes.treeMix
      for (const row of swaps) {
        const batch = trees[row.type]
        const delta=row.compact&&camera?row.p.distanceTo(eye):
          Math.max(dist(row.s,s),camera?row.p.distanceTo(eye)-4:0)
        let fade=smooth(row.reach,row.reach-(row.compact?4.8:10),delta)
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
    ferns?.dispose()
    for (const mesh of forest.children) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    for (const m of [canopy, skyline, depth, woody, woodShadow, botanical, leafDepth, cross]) m.dispose()
    if (--ref.users === 0) {
      atlas.dispose()
      ref.moment.dispose()
      ref.sprays.dispose()
      twigs.dispose()
      for (const map of ref.bark) map.dispose()
      for (const g of Object.values(ref.meshes)) g.dispose()
      shared.delete(scene)
    }
  }
  update(0)
  return { update, dispose, root:forest }
}
