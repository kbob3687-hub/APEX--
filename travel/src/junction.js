import * as T from 'three'
import {Soup,colour,visits,fixed} from './graphics.js'
import {point,sq,clamp,seed,rad,mix} from './region.js'
import {railPhase,signalState} from './drive.js'

// The line and the warning clocks share a spatial datum. One train triggers
// all three crossings in sequence. No copies sliding across local road quads.
function railway(ctx,add){
  const {map,kit,scene,q,config,terrain}=ctx
  const r=map.tracks
  const armatures=[],buckets=[]
  const track=new T.MeshStandardMaterial({metalness:.24,roughness:.64,vertexColors:true,side:T.DoubleSide})
  const length=r.end-r.start,N=Math.ceil(length/96),pitch=length/N
  const train=new T.Group()
  train.name='富士北麓 • 3 両編成'
  train.rotation.set(-Math.atan(r.grade),Math.PI-r.base.heading,0,'YXZ')
  for(let j=0;j<3;j++){
    const car=new T.Mesh(kit.get('railcar',q?0:1),kit.material)
    car.castShadow=car.receiveShadow=true
    car.position.z=-18.69*j
    train.add(visits(car))
  }
  scene.add(train)
  const free=t=>r.records.every(o=>Math.abs(o.t-t)>o.r.half/Math.max(.62,Math.abs(Math.sin(o.p.heading-r.base.heading)))+2.13)
  for(let i=0;i<N;i++){
    const g=new Soup(),start=r.start+i*pitch,mid=start+pitch*.5
    const n=Math.round(pitch/.72)
    const a=(t,x,h)=>point(r.base,t,x,h)
    for(let j=0;j<n;j++){
      const t=start+(j+.5)*pitch/n
      const p=r.sample(t)
      if(free(t)){
        g.box({...p,y:p.y-.269},2.14,.186,.216,j%3?0x503f34:0x665247)
        if(j%4===1){
          for(const side of [-1,1])g.beam(a(t,side*2.396,-.42),a(t,side*2.396,.799),.084,.074,0x767a71)
        }
      }
      if(j%4===2){
        const u=t-pitch/n*2,v=Math.min(t+pitch/n*2,start+pitch)
        for(const s of [-1,1]){
          if(free(t)){
            g.beam(a(u,2.396*s,.636),a(v,2.396*s,.636),.034,.046,0x6b706c,false)
            g.quad(a(u,s*1.395,-.157),a(u,s*2.211,-.58),a(v,s*2.211,-.58),a(v,s*1.395,-.157),0x514846)
          }
        }
      }
      if((j===8||j===n-11||j===(n>>1))&&free(t)){
        g.beam(a(t,2.668,-.85),a(t,2.668,7.663),.193,.19,0x7e7973)
        g.beam(a(t,2.66,6.108),a(t,-.445,6.108),.089,.106,0x828680)
        g.beam(a(t,2.661,7.528),a(t,.279,6.115),.055,.039,0x6e726c)
        g.beam(a(t,0,6.108),a(t,0,5.346),.046,.035,0x503832)
      }
    }
    const end=start+pitch
    g.quad(a(start,-1.41,-.164),a(start,1.41,-.164),a(end,1.41,-.164),a(end,-1.41,-.164),0x51483e)
    for(const side of [-1,1]){
      const b=side*.534
      g.beam(a(start,b,-.049),a(end,b,-.049),.092,.139,0x706361,false)
      g.beam(a(start,b,.017),a(end,b,.017),.071,.029,0xa5a39c,false)
    }
    for(const h of [5.343,6.108])g.beam(a(start,0,h),a(end,0,h),.022,.023,0x282824,false)
    const obj=g.mesh(scene,track,'富士急行線')
    buckets.push({obj,p:r.sample(mid)})
  }
  const h=new Soup()
  for(let i=0;i<12;i++){
    h.beam({x:i*.338,y:0,z:0},{x:(i+1)*.338,y:0,z:0},.076,.076,i%2?0x241e19:0xe2ac21)
  }
  const handle=h.geometry()
  for(const o of r.records){
    const {r:road,s}=o
    const crossing=new Soup()
    for(const side of [-1,1]){
      const p=road.sample(s+side*5.78,side*(road.half+.42),side)
      const a=p.heading
      const post={...p,y:p.y+.104}
      add('crossing',post,a,[1,1,1],0xffffff,{limit:2})
      const pivot=new T.Group()
      const b=point(post,.362,0,.87)
      pivot.position.set(b.x,b.y,b.z)
      pivot.rotation.y=Math.PI-a
      const bar=new T.Mesh(handle,track)
      bar.castShadow=bar.receiveShadow=true
      pivot.add(visits(bar));scene.add(pivot)
      armatures.push({pivot,bar,o,post})
      const k=road.half
      const A=road.sample(s+side*8.04)
      crossing.beam(point(A,0,side*.16,.023),point(A,0,side*(k-.32),.023),.32,.026,0xb9b3a0)
      for(const n of [-1,1]){
        const x=(side*.534+n*.175)
        crossing.beam(point(r.base,o.t-7.31,x,.008),point(r.base,o.t+7.31,x,.008),.19,.016,0x312f2b)
      }
    }
    buckets.push({obj:crossing.mesh(scene,track,'踏切'),p:o.p})
  }
  const prev=terrain.court
  terrain.court=(x,z,y)=>{
    const t=r.at(x,z),d=Math.abs(r.side(x,z))
    if(t>r.start-4&&t<r.end+4&&d<8){
      const level=r.base.y+t*r.grade
      y=mix(y,level-.43,clamp(1.41-d*.185))
    }
    return prev(x,z,y)
  }
  function update(p,time,lit){
    const near=config.distance*.816
    for(const {obj,p:a}of buckets)obj.visible=sq(a.x-p.x,a.z-p.z)<(near+65)**2
    let at=railPhase(time).position
    if(at>r.end+71)at-=79*15
    const dest=r.sample(at)
    train.visible=at>=r.start-12&&at<r.end+58&&sq(dest.x-p.x,dest.z-p.z)<(near+60)**2
    if(train.visible){
      kit.seen.add('railcar')
      train.position.set(dest.x,dest.y+.029,dest.z)
    }
    for(const {pivot,bar,o,post} of armatures){
      pivot.visible=sq(p.x-post.x,p.z-post.z)<near*near
      if(!pivot.visible)continue
      const f=railPhase(time,o.t)
      bar.rotation.z=(1-f.arm)*1.439+.006
      if(f.ring)lit(post,(f.t*4.21%2<1?-1:1)*.32,2.65,.183,0,1.0)
    }
    return at
  }
  return {update,train,armatures,buckets}
}
export function streetside(ctx,add){
  const {map,scene,config}=ctx
  const signals=[]
  for(const node of map.nodes)if(node.signal){
    for(const arm of node.links){
      const {r,dir}=arm
      const p=r.sample(r.atNode(node.i)+dir*(arm.cut+.407),dir*(r.half+.706),dir)
      add('controller',p,p.heading,[1,1,1],0xffffff,{limit:2})
      signals.push({p,node,arm})
    }
  }
  const line=railway(ctx,add)
  const lenses=new T.InstancedMesh(new T.CircleGeometry(.142,14),new T.MeshBasicMaterial({toneMapped:false}),signals.length+10)
  lenses.frustumCulled=false
  lenses.name='信号機'
  scene.add(visits(lenses))
  const colors=[0xff2117,0xffc42b,0x09f9b6].map(colour)
  const transform=new T.Matrix4
  function lit(post,x,y,z,state,scale){
    const a=point({...post,grade:0,bank:0},z,-x,y)
    const count=lenses.count++
    transform.makeRotationY(Math.PI-post.heading)
    transform.scale(new T.Vector3(scale,scale,scale)).setPosition(a.x,a.y,a.z)
    lenses.setMatrixAt(count,transform)
    lenses.setColorAt(count,colors[state])
  }
  const update=(p,time)=>{
    lenses.count=0
    const dist=config.distance*.83
    for(const s of signals){
      const b=s.p
      const d=sq(b.x-p.x,b.z-p.z)
      if(d>dist*dist)continue
      const v=signalState(s.node,s.arm.phase,time)
      lit(b,1.728+.407*(1-v),4.564,.167,v,Math.max(.966,Math.min(1.51,Math.sqrt(d)*.017)))
    }
    const at=line.update(p,time,lit)
    lenses.visible=!!lenses.count
    lenses.instanceMatrix.needsUpdate=true
    if(lenses.instanceColor)lenses.instanceColor.needsUpdate=true
    line.at=at
  }
  return {signals,line,lenses,update}
}
