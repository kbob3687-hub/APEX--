import {gridPoint} from './streets.js'
import { Parts } from './works.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// A common wide camera, behind the driver. Sample three different sub-frusta
// in reverse U so a vehicle passing on our left stays on the driver's left.
export function rearGlass(rig,quality) {
  const width = [332,488,776,1104][quality]
  const target = new T.WebGLRenderTarget(width, Math.round(width/4.2), {
    type:T.HalfFloatType, depthBuffer:true, generateMipmaps:false
  })
  const material = new T.MeshBasicMaterial({map:target.texture, color:0xd1dce0, fog:false, side:T.DoubleSide})
  const smooth = new T.MeshStandardMaterial({color:0x15161a,roughness:.49,metalness:.13,fog:false})
  rig.updateMatrixWorld(true)
  const pt = new T.Vector3()
  rig.traverse(o=>{
    if (!o.isMesh || o.material.name!=='Mirror') return
    const geo = o.geometry, p=geo.attributes.position
    const uv = new T.BufferAttribute(new Float32Array(p.count*2),2)
    for(let i=0;i<p.count;i++) {
      pt.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
      const left=pt.x<0
      const u = (pt.x-(left?-.636:1.354))/.21
      uv.setXY(i,(left?.758:.242)-u*.476,.5+(pt.y+.122)/.108)
    }
    geo.setAttribute('uv',uv)
    o.material = material
  })
  const mount = new T.Group()
  mount.position.set(.291,.213,-.478)
  mount.rotation.set(.29,-.145,-.064,'YXZ')
  const frame = (w,h,d,r,x,y,z) => {
    const part = new T.Mesh(new RoundedBoxGeometry(w,h,d,2,r),smooth)
    part.position.set(x,y,z)
    mount.add(part)
    return part
  }
  frame(.249,.072,.027,.011,0,0,-.013)
  frame(.04,.10,.047,.011,0,.068,-.035)
  frame(.043,.012,.014,.005,0,-.035,-.011)
  const shape = new T.Shape()
  const w=.1175,h=.030,r=.009
  shape.moveTo(-w+r,-h)
  shape.lineTo(w-r,-h).quadraticCurveTo(w,-h,w,-h+r)
  shape.lineTo(w,h-r).quadraticCurveTo(w,h,w-r,h)
  shape.lineTo(-w+r,h).quadraticCurveTo(-w,h,-w,h-r)
  shape.lineTo(-w,-h+r).quadraticCurveTo(-w,-h,-w+r,-h)
  const geo = new T.ShapeGeometry(shape,5), pos=geo.attributes.position
  for (let i=0;i<pos.count;i++)
    geo.attributes.uv.setXY(i,.50-pos.getX(i)*2.65,.5+pos.getY(i)*11.1)
  const glass = new T.Mesh(geo,material)
  glass.position.z=.001
  mount.add(glass)
  rig.add(mount)
  return target
}

// Balanced and low avoid resubmitting all of the foliage and rail hardware
// to a 116px-high target. Same road mesh and lane markings as the front view.
// The sole extra geometry per 160m is a small colour-batched roadside strip.
function backscene(scene,net,m) {
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const tiles=[],ridges=[]
  const distant=new T.MeshLambertMaterial({color:0x696456,side:T.DoubleSide})
  scene.traverse(o=>{
    if(o.isLight||o.name==='Canopy'||o.renderOrder===1000 || o.renderOrder===50 || o.name==='Massif' ||
       o.material===m.road || (o.isMesh&&o.material.emissiveMap && o.material.vertexColors) ||
       o.name==='Wharf headlands'||o.name==='Retaining cap'||o.name==='Palm trunks'||o.name==='Palms'||
       o.material?.name?.startsWith('Quay / ')||o.name==='Quay 4 pavement'||
       o.material?.name==='Shop windows'||o.userData.mirror) o.layers.enable(2)
    if(o.name==='Inland ridge'){
      const g=o.userData.distanceMesh?.coarse??o.geometry
      const ridge=new T.Mesh(g,distant)
      ridge.name='Mirror hillside'
      ridge.layers.set(2)
      ridge.matrixAutoUpdate=false
      ridges.push(ridge)
    }
  })
  scene.add(...ridges)
  // The short rear pass uses the same raised sidewalks as the player.
  // Fill cracks at shop entrances with a simple copy of the foundation,
  // including the five-metre drop of the car park. No ocean between blocks.
  const city=net.roads[4],slab=new Parts()
  for(const [s0,s1,left,right] of [[300,601,-180,-5.76],[318,356,-221,-180],[419,441,-221,-180]]){
    for(let s=s0;s<s1;s+=5)for(let x=left;x<right;x+=10){
      const pt=(u,v)=>gridPoint(city,Math.min(s1,u),Math.min(right,v),-.259)
      slab.quad(pt(s,x),pt(s,x+10),pt(s+5,x+10),pt(s+5,x),0x857d72)
    }
  }
  const foundation=slab.mesh(scene,material,false,false)
  foundation.layers.set(2)
  foundation.name='Quay subgrade'
  tiles.push({p:gridPoint(city,431,-115),o:foundation})
  for(const r of net.roads) {
    for(let s0=0;s0<r.length;s0+=160) {
      const b=new Parts(),stop=Math.min(r.length,s0+160)
      for(let s=s0;s<stop;s+=5) {
        const t=Math.min(s+5,stop), A=r.sample(s), B=r.sample(t)
        const a=(x,h=0)=>r.point(A,x,h), c=(x,h=0)=>r.point(B,x,h)
        const vault=r.depth(s)>0,city=r.urban?.(s),bridge=r.zone(s)==='bridge'
        if(vault)b.quad(a(-6.6,6.5),a(6.6,6.5),c(6.6,6.5),c(-6.6,6.5),0x544d4b)
        for(const sign of [-1,1]) {
          const x=sign*6.25-(sign<0?r.widen(s):0), u=sign*6.25-(sign<0?r.widen(t):0)
          if(city&&r.id===4&&sign<0&&s>=300&&t<=565)continue
          b.quad(a(x*.92,-.13),a(x*1.28,-.11),c(u*1.28,-.11),c(u*.92,-.13),0x939080)
          if(vault){
            b.quad(a(x),a(x,6.52),c(u,6.52),c(u),0x554f4c)
            b.quad(a(x*.98,4.9),a(x*.98,5.08),c(u*.98,5.08),c(u*.98,4.9),s%15?0x91806a:0xffefb8)
            continue
          }
          if(city){
            b.quad(a(x),a(x,.2),c(u,.2),c(u),0xc2b7a2)
            b.quad(a(x,.2),a(x*3,.2),c(u*3,.2),c(u,.2),0x797674)
            continue
          }
          if(!bridge) {
            const v=sign*36
            const p=r.at(s,v),q=r.at(t,v)
            const col=sign>0?0x706654:0x585e39
            b.quad(a(x,-.146),p,q,c(u,-.146),col)
            // The real canopy is on the mirror layer. Extra triangle trees
            // here used to cross the road in front of the same planting.
          }
          b.quad(a(x,.49),a(x,.8),c(u,.8),c(u,.49),0x817d72)
          b.quad(a(x,.8),a(x-sign*.13,.81),c(u-sign*.13,.81),c(u,.8),0xcdc5b2)
          b.quad(a(x),a(x,.7),a(x+sign*.17,.7),a(x+sign*.17),0x544f49)
        }
      }
      const o=b.mesh(scene,material,false,false)
      o.layers.set(2)
      tiles.push({p:r.flat((s0+stop)*.5),o})
    }
  }
  return (p,sys)=>{
    material.color.setRGB(.13+.71*sys.day,.16+.64*sys.day,.23+.52*sys.day)
    for(const strip of ridges){
      const b=strip.geometry.boundingSphere
      strip.visible=p.distanceToSquared(b.center)<(b.radius+1050)**2
    }
    for(const {o,p:pt} of tiles)o.visible=p.distanceToSquared(pt)<350*350
  }
}

export function rearCamera(renderer,scene,car,quality,net,m) {
  const camera = new T.PerspectiveCamera(31,4.2,.22,5400)
  const target = car.rear
  const simple=quality<2 ? backscene(scene,net,m) : null
  if(simple){
    camera.layers.set(2)
    // Shells and curbs read at this size. The main window canopies,
    // pillars and street furniture are under one pixel in the rear pass.
    scene.traverse(o=>{
      if(o.name==='Quay 4 cement'||o.name.startsWith('Roadstead ')||o.name==='Silver gulls'||o.name==='Wake')o.layers.disable(2)
    })
  }
  const exclude = [], saved=[]
  // Small, nearby vegetation and translucent sprites dominate vertex cost for
  // negligible coverage at this scale. Retain the real roads, scenery and traffic.
  scene.traverse(o=>{
    if (o.isPoints || o.isSprite || (o.isInstancedMesh &&
        /^(Verge|Highland|Coastal scan |Sedge|Grass|Meadow|Forebank)/.test(o.name))) exclude.push(o)
  })
  let elapsed=1,frames=0,detail=null
  const last=new T.Vector3()
  return {
    get frames(){return frames},
    get stats(){return detail},
    draw(dt,active,postpone=false) {
      if (!active || car.sys.noMirror) {elapsed=1;return}
      elapsed+=dt
      const root=car.root
      // Stagger the two planar cameras, never defer a new view or teleport.
      if(postpone&&elapsed<.142&&last.distanceToSquared(root.position)<160)return
      if (elapsed<1/[8,12,20,30][quality] && last.distanceToSquared(root.position)<180) return
      elapsed=0
      last.copy(root.position)
      camera.position.set(0,(car.sys.eye??1.069)+.101,1.10).applyQuaternion(root.quaternion).add(root.position)
      camera.quaternion.copy(root.quaternion)
      camera.rotateY(Math.PI)
      camera.rotateX(-.043)
      const old = renderer.getRenderTarget()
      const shadow = renderer.shadowMap.needsUpdate
      try {
        renderer.shadowMap.needsUpdate=false
        car.cam.visible=false
        simple?.(root.position,car.sys)
        if(!simple)for(const item of exclude)if(item.visible){item.visible=false;saved.push(item)}
        renderer.setRenderTarget(target)
        renderer.render(scene,camera)
        detail=[renderer.info.render.calls,renderer.info.render.triangles]
        frames++
      } finally {
        renderer.setRenderTarget(old)
        car.cam.visible=true
        for(const item of saved)item.visible=true
        saved.length=0
        renderer.shadowMap.needsUpdate=shadow
      }
    }
  }
}
