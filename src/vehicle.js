import caliperPaint from '../assets/cycles/caliper_base.png'
import caliperFields from '../assets/cycles/caliper_nra.png'
import sidewallPaint from '../assets/cycles/sidewall_base.png'
import sidewallFields from '../assets/cycles/sidewall_nra.png'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Electrics } from './electrics.js'
import { cabin } from './cabin.js'
import rotorPaint from '../assets/cycles/rotor_base.png'
import rotorFields from '../assets/cycles/rotor_nra.png'
import { bakedSurface,contactMask } from './baked.js'
import glb from '../assets/vela_ao.glb'
import tourGLB from '../assets/touring_ao.glb'
import {drivingShadows} from './casters.js'
import {cars} from './cars.js'
import { clamp, mix, angle, sin, cos, abs, smooth } from './route.js'
export const paints = [0xf85c21, 0x157794, 0xbfc2bf, 0x383942, 0xb21829, 0xe9a82f]
// Ground occlusion is separate from sun shadows. A low diffuser produces
// short, broad occlusion, but each contact patch has a much shorter penumbra.
export function shade() {
  const w = 256,
    h = 384,
    data = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = Math.abs(3.9 * ((i + 0.5) / w - 0.5)),
        z = 6.35 * ((j + 0.5) / h - 0.5)
      const rear = z > 0,
        dz = Math.abs(z)
      const fender = 0.81 + 0.04 * Math.cos((dz - 1.35) * 3.3)
      const body = Math.hypot(Math.max(x - fender, 0), Math.max(dz - (rear ? 2.09 : 2), 0))
      const tire = (x - (rear ? 0.861 : 0.851)) / (rear ? 0.158 : 0.129),
        axle = dz - 1.35
      const heel = Math.max(Math.abs(tire) - 0.69, 0) ** 2 + Math.max(Math.abs(axle) - 0.064, 0) ** 2 * 36
      const ambient = 0.68 * Math.exp(-body * body * 6.5) + 0.14 * Math.exp(-body * body * 24)
      const contact = 0.56 * Math.exp(-heel * 0.43) + 0.43 * Math.exp(-heel * 8.1)
      data[(j * w + i) * 4 + 3] = Math.round(255 * (1 - (1 - ambient) * (1 - contact)))
    }
  const alpha = new T.DataTexture(data, w, h)
  alpha.flipY = true
  alpha.generateMipmaps = true
  alpha.minFilter = T.LinearMipmapLinearFilter
  alpha.magFilter = T.LinearFilter
  alpha.needsUpdate = true
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.9, 6.35).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: alpha,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      toneMapped: false,
    }),
  )
  shadow.position.y = 0.024
  shadow.renderOrder = 1
  return shadow
}

// The Blender pass stores scalar visibility at glTF split vertices. Feed it to
// both indirect lobes rather than darkening the albedo or emissive inserts.
function finish(mat, name) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float _visibility; varying float shellAO; varying vec3 shellPoint;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     shellAO=_visibility;
     shellPoint=position;
   `,
      )
    s.fragmentShader =
      'varying float shellAO; varying vec3 shellPoint;\n' +
      s.fragmentShader.replace(
        '#include <aomap_fragment>',
        `
      #include <aomap_fragment>
      float cavity=mix(.39,1.,shellAO);
      reflectedLight.indirectDiffuse*=cavity*cavity;
      reflectedLight.indirectSpecular*=cavity;
    `,
      )
    contactMask(s,'cavity*cavity')
    if (name === 'Shadow') {
      // The grilles have a recessed core behind the raised struts. Average
      // the perforations at a distance so they do not shimmer while driving.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        vec2 p=shellPoint.xy*41.;
        vec2 span=vec2(1.,1.732051);
        vec2 a=mod(p,span)-.5*span;
        vec2 b=mod(p-.5*span,span)-.5*span;
        vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
        float d=max(h.x,dot(h,vec2(.5,.866025)));
        float w=max(.013,max(fwidth(p.x),fwidth(p.y)));
        float lattice=smoothstep(.425-.4*w,.425+.4*w,d);
        lattice=mix(lattice,.245,smoothstep(.33,.76,w));
        float grille=1.-smoothstep(-1.992,-1.92,shellPoint.z);
        float atten=mix(.42,.07+lattice*.7,grille);
        reflectedLight.directSpecular*=atten;
        reflectedLight.directDiffuse*=atten;
        reflectedLight.indirectSpecular*=atten;
      `,
      )
    }
    if (name === 'Tail') {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float lens=shellPoint.x*210.;
        float rib=cos(lens)*(1.-smoothstep(.9,2.7,fwidth(lens)));
        totalEmissiveRadiance*=.95+.12*rib;
      `,
      )
    }
    if (name === 'Carbon') {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
     #include <roughnessmap_fragment>
     vec2 weave=vec2(shellPoint.x+shellPoint.y*.81,shellPoint.z+shellPoint.y*.69)*145.;
     float factor=1.-smoothstep(.35,.72,max(fwidth(weave.x),fwidth(weave.y)));
     float braid=sin(weave.x*3.14159)*sin(weave.y*3.14159)*factor;
     roughnessFactor+=.061*braid;
     diffuseColor.rgb*=1.+.44*braid;
    `,
      )
    }
  }
  mat.customProgramCacheKey = () => 'vela-finish-' + name
}
// The rotor travels with the wheel. Its caliper and the 3-D wheel hardware
// remain separate. Keep the same glTF pivot and the same axle orientation.
function rotorUV(g){
  const p=g.getAttribute('position')
  const n=g.getAttribute('normal')
  const side=Math.sign(p.getX(0))
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  let face=0
  for(let j=0;j<p.count;j++)face=Math.max(face,side*p.getX(j))
  for(let j=0;j<p.count;j++){
    uv.setXY(j,.5-side*p.getZ(j)/.436,.5+p.getY(j)/.436)
    if(side*p.getX(j)>face-.0001)n.setXYZ(j,side,0,0)
  }
  n.needsUpdate=true
  g.setAttribute('uv',uv)
}
function discardPaintedVents(obj){
  const g=obj.geometry,index=g.getIndex(),p=g.getAttribute('position')
  if(!index)return
  const face=obj.name.startsWith('WheelF')?.066:.089
  const keep=[]
  function isVent(i){
    const r=Math.hypot(p.getY(i),p.getZ(i))
    return Math.abs(Math.abs(p.getX(i))-face)<.00001&&r>.144&&r<.20
  }
  for(let j=0;j<index.count;j+=3){
    let a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2)
    if(!(isVent(a)&&isVent(b)&&isVent(c)))keep.push(a,b,c)
  }
  // Refuse to remove geometry from an unrecognised wheel revision.
  if(index.count-keep.length===207*3)g.setIndex(keep)
}
// Unroll each half of the lathed carcass. Splitting corners along the UV
// seam prevents the 0/1 discontinuity from streaking across the sidewall.
function mouldTyre(o) {
  const rear=o.name.startsWith('WheelR')
  const width=rear?.154:.131
  const side=o.name[6]==='R'?1:-1
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry
  const p=g.getAttribute('position')
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i)
    const u=.5-Math.atan2(y,-side*z)/(2*Math.PI)
    const r=Math.hypot(y,z),edge=Math.max(0,width-Math.abs(p.getX(i)))
    let arc=r-.28+edge*T.MathUtils.smoothstep(r,.330,.355)
    if(r>.347&&edge>.022)arc=.078+edge
    uv.setXY(i,u,T.MathUtils.clamp(arc/.242,.001,.999))
  }
  for(let i=0;i<p.count;i+=3){
    const a=uv.getX(i),b=uv.getX(i+1),c=uv.getX(i+2)
    if(Math.max(a,b,c)-Math.min(a,b,c)>.5)for(let j=i;j<i+3;j++){
      if(uv.getX(j)<.5)uv.setX(j,1+uv.getX(j))
    }
  }
  g.setAttribute('uv',uv)
  o.geometry=g
}
// Front shells are stored in knuckle space. Both rear shells live in body
// space. U follows the curved casting and V follows its radius. The axle's
// spinning rotor UVs must never be reused on the stationary brake hardware.
function castingUV(o) {
  const rear=o.name==='Vela_Caliper'
  const g=o.geometry,p=g.getAttribute('position')
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
    const side=Math.sign(p.getX(i))
    const y=p.getY(i)-(rear?.358:0),z=p.getZ(i)-(rear?1.35:0)
    const a=Math.atan2(z,y)-(rear?-1.47:1.47)
    const r=Math.hypot(y,z)
    uv.setXY(i,.5-side*a*.193/.224,(r-.111)/.14)
  }
  g.setAttribute('uv',uv)
}
// Conform the turn repeaters to the actual curved strips authored in Blender.
// Surface patches retain the glTF triangles so they also track body pitch.
function repeaters(body,dedicated=false) {
  const sides=[[],[]], glass=[0,1].map(()=>new T.MeshBasicMaterial({
    color:new T.Color(1,.322,.007),toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,
    side:T.DoubleSide
  }))
  body.traverse(o=>{
    if(!o.isMesh||!(dedicated?['Signal']:['Tail','Head','Amber']).includes(o.material.name))return
    const geo=o.geometry,p=geo.attributes.position,idx=geo.index
    for(let side=0;side<2;side++){
      const list=[]
      for(let i=0;i<(idx?.count??p.count);i+=3) {
        const a=idx?idx.getX(i):i
        if(p.getX(a)*(side?1:-1)<(dedicated?.2:o.material.name==='Head'?.728:.621)) continue
        list.push(a,idx?idx.getX(i+1):i+1,idx?idx.getX(i+2):i+2)
      }
      if(!list.length)continue
      const sub=new T.BufferGeometry()
      sub.setAttribute('position',p)
      sub.setIndex(list)
      const part=new T.Mesh(sub,glass[side])
      part.visible=false
      sides[side].push({o,part})
    }
  })
  for(const list of sides)for(const {o,part} of list)o.add(part)
  return (sys)=>{
    for(const {part} of sides[0])part.visible=sys.left
    for(const {part} of sides[1])part.visible=sys.right
  }
}
function plate(o,index) {
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=160
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#e9e8df';ctx.fillRect(0,0,512,160)
  ctx.lineWidth=5;ctx.strokeStyle='#222930';ctx.strokeRect(6,6,500,148)
  ctx.fillStyle='#223645';ctx.fillRect(7,7,498,31)
  ctx.font='bold 24px Arial';ctx.fillStyle='#e5e8eb';ctx.textAlign='center'
  ctx.fillText('A P E X     /     C O A S T',256,31)
  ctx.fillStyle='#162431';ctx.font='bold 106px Arial'
  ctx.fillText(['KT-082','AS-491','TX-619'][index],256,132,403)
  const geo=o.geometry,pos=geo.attributes.position
  geo.computeBoundingBox()
  const {min,max}=geo.boundingBox
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
  for(let j=0;j<pos.count;j++)
    uv.setXY(j,(pos.getX(j)-min.x)/(max.x-min.x),(pos.getY(j)-min.y)/(max.y-min.y))
  geo.setAttribute('uv',uv)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  o.material=new T.MeshStandardMaterial({name:'Plate',map:tex,metalness:.08,roughness:.46,side:T.DoubleSide})
}
export async function vehicle(scene, quality) {
  const [asset,tour]=await Promise.all([glb,tourGLB].map(source=>new GLTFLoader().parseAsync(source.buffer,'')))
  const root = new T.Group(),
    body = asset.scene,
    materials = {}
  scene.add(root)
  const contact=shade()
  root.add(body, contact)
  body.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = true
    o.castShadow = quality > 1 || ['Paint', 'Glass', 'Tire', 'Piano'].includes(o.material.name)
    let name = o.material.name
    if(name==='Caliper'&&(o.name==='Vela_Caliper'||o.name.startsWith('Steer'))){
      name='Monobloc'
      castingUV(o)
      o.material=materials.Monobloc??bakedSurface('caliper',caliperPaint,caliperFields,{
        metal:.23,rough:1.,strength:.91,ao:.83,baseMean:.36,roughMean:.456,wheelWell:true
      })
    }
    if(name==='Tire'){
      mouldTyre(o)
      o.material=materials.Tire??bakedSurface('sidewall',sidewallPaint,sidewallFields,{
        rough:1.,strength:.93,ao:.82,baseMean:.025,roughMean:.693,repeat:true,wheelWell:true
      })
    }
    // Only the original tyre's decorative strips are superseded. The
    // side glass seals and other black trim are different glTF objects.
    if(name==='Seal'&&o.name.startsWith('Wheel')&&o.geometry.index?.count===2448)o.visible=false
    if(name==='Ceramic'){
      rotorUV(o.geometry)
      o.material=materials.Ceramic??bakedSurface('rotor',rotorPaint,rotorFields,
        {metal:.59,strength:.92,ao:.88,rough:1,baseMean:.237,roughMean:.47})
    }
    if(name==='Carbon'&&o.name.startsWith('Wheel'))discardPaintedVents(o)
    if (name === 'Paint')
      o.material =
        materials.Paint ??
        new T.MeshPhysicalMaterial({
          name: 'Paint',
          color: paints[0],
          metalness: 0.572,
          roughness: 0.287,
          clearcoat: 1,
          clearcoatRoughness: 0.097,
        })
    if (name === 'Glass') {
      o.material.metalness = 0.12
      o.material.roughness = 0.073
      o.material.color.set(0x131c20)
    }
    if (name === 'Head') o.material.emissiveIntensity = 2.6
    if (name === 'Carbon') {
      o.material.roughness = 0.32
      o.material.color.setHex(0x25282a)
    }
    if (name === 'Piano') {
      o.material.metalness = 0.16
      o.material.color.setHex(0x111315)
    }
    if (name === 'Alloy') {
      o.material.color.setHex(0xa7a9aa)
      o.material.roughness = 0.24
    }
    if (!materials[name] && !['Paint', 'Glass', 'Amber', 'Head', 'Brake', 'Ceramic','Tire','Monobloc'].includes(name))
      finish(o.material, name)
    if (o.castShadow) o.material.shadowSide = T.DoubleSide
    materials[name] = o.material
  })
  // Give the thin floor of the source model a solid inner tub between
  // the arches. Its shadow closes leaks at low solar angles.
  const stations = [
    [-2.14, 0.51],
    [-1.98, 0.77],
    [-1.8, 0.785],
    [-1.72, 0.61],
    [-0.98, 0.61],
    [-0.88, 0.83],
    [0.91, 0.83],
    [1, 0.63],
    [1.72, 0.63],
    [1.8, 0.83],
    [1.99, 0.74],
    [2.095, 0.5],
  ]
  const floorPlan = new T.Shape([
    ...stations.map(([z, x]) => new T.Vector2(x, -z)),
    ...stations.reverse().map(([z, x]) => new T.Vector2(-x, -z)),
  ])
  const pan = new T.Mesh(
    new T.ExtrudeGeometry(floorPlan, { depth: 0.29, bevelEnabled: false }).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x0b0c0d }),
  )
  pan.position.y = 0.14
  pan.castShadow = true
  pan.material.shadowSide = T.DoubleSide
  body.add(pan)
  let wheels = ['FL', 'FR', 'RL', 'RR'].map((n) => body.getObjectByName('Wheel' + n))
  let brakes = ['FL', 'FR'].map((n) => body.getObjectByName('Steer' + n))
  for (const part of [...wheels, ...brakes]) if (part) root.attach(part)
  const lamp = new T.SpotLight(0xffe8bd, 0, 65, 0.43, 0.62, 1.15)
  lamp.position.set(0, 0.93, -1.8)
  lamp.target.position.set(0, -0.46, -14)
  scene.add(lamp, lamp.target)
  let yaw = null,
    fov = 50,
    lean = 0,
    flare = 0
  const cam = new T.PerspectiveCamera(50, 1, 0.11, 6900)
  const dashboard = await cabin(cam,quality)
  const sys = new Electrics()
  const shells=[body,...[0,1,2].map(i=>tour.scene.getObjectByName('Car'+i))]
  for(const shell of shells.slice(1)){
    root.add(shell)
    shell.traverse(o=>{
      if(!o.isMesh)return
      const name=o.material.name
      if(!o.geometry.getAttribute('_visibility'))throw Error('Missing body bake for '+o.name)
      o.castShadow=quality>1||['Paint','Glass','Piano','Shadow'].includes(name)
      o.receiveShadow=true
      if(name==='Plate')plate(o,shells.indexOf(shell)-1)
      else if(['Paint','Glass','Brake','Head','Tail','Carbon','Shadow','Seal','Piano'].includes(name))
        o.material=materials[name]
      else if(name==='Signal'){
        o.material.emissiveIntensity=.038
        o.material.color.set(0x6e3119)
      } else if(!o.material.userData.finished){
        finish(o.material,name)
        o.material.userData.finished=true
      }
    })
  }
  const indicators=shells.map((o,i)=>repeaters(o,i>0))
  // Only the original Vela has fixed rear callipers in its body. Duplicate
  // the hub-mounted front castings for the new wheelbase positions.
  const rearCast=brakes.map(o=>o.clone())
  root.add(...rearCast)
  const shadowLOD=quality<=1?drivingShadows(root,shells,wheels):null
  let active=-1,spec,activeBody
  function use(id) {
    if(id===active)return
    spec=cars[id]
    active=id
    activeBody=shells[id]
    for(const shell of shells)shell.visible=shell===activeBody
    for(let j=0;j<4;j++) {
      const rear=j>=2
      const x=spec.track+(rear?(active?.004:.01):0)
      for(const node of [wheels[j],rear?rearCast[j-2]:brakes[j]]){
        node.position.set((j&1?1:-1)*x,spec.radius,rear?spec.wheel:-spec.wheel)
        const r=spec.radius/.358
        node.scale.set(!active?1:(rear?.87:.98)*(.996+(id===3?.073:0)),r,r)
      }
      if(rear)rearCast[j-2].visible=!!active
    }
    contact.scale.set(spec.track/.851,1,spec.wheel/1.35)
    sys.eye=spec.eye
    yaw=null
  }
  use(0)
  function update(p, d, tunnel, time, dt, mode, aspect, orbit, lookBack, lights = false, walls=null) {
    const interior = mode === 5 && !lookBack
    root.visible = !interior
    sys.inside=interior
    sys.lights=lights
    use(d.model)
    shadowLOD?.(mode)
    indicators[active](sys)
    root.position.set(p.x - p.fz * d.x, p.y + p.bank * d.x + 0.002, p.z + p.fx * d.x)
    root.rotation.set(Math.atan(p.grade), -p.heading, Math.atan(p.bank), 'YXZ')
    root.rotateY(-d.yaw)
    activeBody.rotation.set(d.pitch, 0, d.roll, 'YXZ')
    for (let j = 0; j < 4; j++)
      if (wheels[j]) {
        wheels[j].rotation.set(-d.distance / spec.radius, j < 2 ? -d.steer : 0, 0, 'YXZ')
        if (brakes[j]) brakes[j].rotation.y = -d.steer
      }
    materials.Tail.emissiveIntensity = d.braking ? 5.3 : lights ? 1.75 : 0.83
    materials.Brake.emissiveIntensity = d.braking ? 22 : 0.08
    materials.Paint.envMapIntensity = 0.82 - tunnel * 0.65
    materials.Glass.envMapIntensity = 0.98 - tunnel * 0.91
    lamp.position.set(0, .93+(spec.eye-1.069)*.57, -spec.length+.48).applyQuaternion(root.quaternion).add(root.position)
    lamp.target.position
      .set(d.steer * 5, sys.high ? .42 : -.24, -16)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    lamp.distance = sys.high ? 126 : 65
    lamp.angle = sys.high ? .327 : .43
    lamp.intensity = lights ? (sys.high ? 590 : 260) - 60 * tunnel : 0
    if(sys.studio){
      // Reuse the headlamp slot in the workshop, with the key suspended
      // above the front quarter. The same shader variants remain resident.
      lamp.position.set(3.4,5.21,-2.31).applyQuaternion(root.quaternion).add(root.position)
      lamp.target.position.copy(root.position)
      lamp.angle=1.18
      lamp.color.set(0xfff2e6)
      lamp.intensity=18.2
      lamp.distance=15
    }else lamp.color.set(0xffe8bd)
    if (materials.Head) materials.Head.emissiveIntensity = lights ? 5.1 : 0.58
    const snap = yaw === null,
      menu = mode === -1,
      photo = mode === 4
    let k = clamp(abs(d.speed) / 77)
    let targetYaw = p.heading + mix(d.yaw, d.course, 0.59)
    yaw = snap ? targetYaw : yaw + angle(targetYaw - yaw) * (1 - Math.exp(-dt * 8.7))
    cam.aspect = aspect
    cam.clearViewOffset()
    let pos = cam.position,
      tgt = new T.Vector3(),
      zero = root.position
    function local(x, y, z) {
      return new T.Vector3(x, y, z).applyQuaternion(root.quaternion).add(zero)
    }
    let wanted = 52 + k * 8 + (d.boosting ? 5 : 0)
    if (menu || photo) {
      let theta = menu ? 0.525 + 0.043 * sin(time * 0.2) : orbit.a
      let rad = menu ? 7.25 : orbit.r*(orbit.offset?clamp(1.78/aspect,1,1.32):1)
      pos.copy(local(sin(theta) * rad, menu ? 1.33 + 0.065 * sin(time * 0.31) : orbit.h, cos(theta) * rad))
      tgt.copy(local(0, (menu ? .73 : .69)+(spec.eye-1.069)*.55, 0))
      // Keep a photo orbit on the visible side of the tunnel lining.
      // The chord is shortened before the near plane hits a wall.
      if(photo&&tunnel>.979&&!p.free&&!sys.studio){
        const outX=d.x+(pos.z-zero.z)*p.fx-(pos.x-zero.x)*p.fz
        const limit=5.59*Math.sqrt(Math.max(.1,1-Math.max(0,orbit.h-2.87)**2/26.7))
        if(Math.abs(outX)>limit){
          const t=clamp((outX-Math.sign(outX)*limit)/(outX-d.x),0,.715)
          pos.lerp(tgt,t)
        }
      }
      if(photo&&!sys.studio&&tunnel<.02){
        const shift=(pos.z-zero.z)*p.fx-(pos.x-zero.x)*p.fz
        if(Math.abs(shift+d.x)>5.98&&Math.abs(d.x)<4.73){
          const at=(Math.sign(shift)*5.98-d.x)/shift
          const baseHeight=p.bank*at*shift+p.grade*at*((pos.x-zero.x)*p.fx+(pos.z-zero.z)*p.fz)
          if(at>.12)pos.y=Math.max(pos.y,tgt.y+(1.39+baseHeight+zero.y-tgt.y)/at)
        }
      }
      wanted = menu ? 36 : orbit.fov+(orbit.offset?1.13*(spec.length-2.22)*4:0)
      if(photo&&orbit.offset)cam.setViewOffset(aspect*1000,1000,-aspect*1000*orbit.offset,0,aspect*1000,1000)
      if (menu) cam.setViewOffset(aspect * 1000, 1000, -aspect * 1000 * 0.175, 4, aspect * 1000, 1000)
    } else if (lookBack) {
      pos.copy(local(0.02, 1.78, -6.3))
      tgt.copy(local(0, 0.78, 0))
      wanted = 50
    } else if (interior) {
      const eye=spec.eye+sys.seat
      pos.copy(local(-.37-d.ay*.0011,eye,.135+d.ax*.0015))
      tgt.copy(local(-.37,eye-.74+d.pitch*9,-19))
      wanted = 65 + 3.6*k
    } else if (mode === 2 || mode === 3) {
      pos.copy(mode === 2 ? local(-.28,spec.eye-.009,-.73) : local(0,.47,-spec.length-.09))
      tgt.copy(local(mode === 2 ? -0.28 : 0, mode === 2 ? 0.39 : 0.16, -16))
      wanted = 66 + k * 9
    } else {
      let dist = (mode === 0 ? 6.25 : 8.38)+.9*(spec.eye-1.069) + k * 0.61 + (d.boosting ? 0.37 : 0)
      let rise = (mode === 0 ? 2.18 : 3.59)+1.1*(spec.eye-1.069) + k * 0.13
      const camGrade=p.free?p.grade*cos(yaw-p.heading)+p.bank*sin(yaw-p.heading):p.grade
      pos.copy(zero).addScaledVector(new T.Vector3(-sin(yaw), -camGrade, cos(yaw)), dist)
      pos.y += rise
      let ahead = mode === 0 ? 5.8 : 6.8
      tgt.copy(zero).addScaledVector(new T.Vector3(sin(yaw), camGrade, -cos(yaw)), ahead)
      tgt.y += (mode === 0 ? .24 : .06)+.46*(spec.eye-1.069)
      lean = mix(lean, clamp(-d.ay * 0.00155, -0.045, 0.045), 1 - Math.exp(-dt * 4))
    }
    fov = snap || mode === 4 ? wanted : mix(fov, wanted, 1 - Math.exp(-dt * 8))
    cam.fov = fov
    let jiggle = menu || photo ? 0 : d.hit * 0.094 + k * k * 0.015 + (d.boosting ? 0.021 : 0)
    pos.x += jiggle * sin(time * 81)
    pos.y += jiggle * sin(time * 63)
    if(walls&&!sys.studio&&(photo||lookBack||mode===0||mode===1))
      cam.fov+=walls.move(pos,tgt,zero,spec.eye,dt,snap,photo)
    cam.lookAt(tgt)
    cam.rotateZ(mode >= 0 && mode <= 1 ? lean - p.bank * 0.24 : 0)
    if(interior){
      const ease=snap?1:1-Math.exp(-dt*12)
      sys.look=mix(sys.look,sys.pan+clamp(d.yawRate*.073,-.061,.061),ease)
      sys.lean=clamp(d.ay*.0015-d.roll*.39,-.046,.046)
      cam.rotateZ(-sys.lean)
      cam.rotateY(-sys.look)
      cam.rotateX(sys.tilt)
    } else sys.look=0
    dashboard.update(d,interior,tunnel,sys,dt,p)
    cam.updateProjectionMatrix()
    return cam
  }
  return {
    root,
    materials, sys, use, rear:dashboard.rear,
    get spec(){return spec},
    cam,
    update,
    cut() {
      yaw = null
    },
    paint(i) {
      materials.Paint.color.set(paints[i])
    },
  }
}

