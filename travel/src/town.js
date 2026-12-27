import * as T from 'three'
import {key,width,cell,urban} from './civil.js'
import {point,seed,clamp,rad,mix,smooth,sq} from './region.js'
import {Soup,Instances,visits,colour} from './graphics.js'
import {parcels,bearing,market} from './parcels.js'
import {guideBoards} from './directions.js'
import {utility} from './utility.js'
import {streetside} from './junction.js'

const unit=[1,1,1]
function planting(ctx,add,into,estate){
  const {map}=ctx
  const cables=(p,t,w,sag)=>{
    const v=into(p)
    v.wires.push([p,t,w,sag])
  }
  for(const r of map.roads){
    const rnd=seed(2411+r.i*298712),main=market(r.i)
    const start=r.startCut+4,end=r.length-r.endCut-5
    const previous=[]
    let count=0
    const span=main?32.2:44.3
    for(let s=start+6.72;s<end;s+=span*(.938+rnd()*.117),count++){
      const district=urban(r.i,s),reverse=r.i%2===0
      let across=null
      for(const side of [-1,1]){
        const h=clamp(s+(side<0?0:main?3.83:5.21),start,end)
        if(!main&&side===(reverse?1:-1))continue
        if(!district&&(![0,15,32,33,34].includes(r.i)||count%7===0))continue
        if(r.tunnel(h)>.01||r.bridge(h)||r.onBay(h,side,2.05)||r.rail.some(v=>Math.abs(v-h)<9.1))continue
        const t=r.sample(h),b=point(t,0,side*(r.half+(district?.87:1.57)),district?.074:-.065)
        if(!estate.free(b.x,b.z,.26))continue
        const base={...b,fx:t.fx,fz:t.fz}
        add('pillar',base,t.heading+Math.PI/2,unit,0xffffff,{limit:2})
        const prev=previous[side]
        if(prev&&h-prev.s<span*2.14){
          const full=main||district&&rnd()>.58
          const rows=full?[[10.8,1.10,.017],[10.8,-1.10,.021],[9.64,.871,.015],[9.64,-.871,.017],[7.83,-.61,.027],[7.83,.61,.036],[5.84,-.51,.036],[5.84,.51,.024]]:[[10.8,1.10,.021],[10.8,-1.10,.027],[7.83,.61,.03],[5.84,.51,.034]]
          for(const [y,offset,dia]of rows){
            const a=point(prev.base,0,offset,y),b=point(base,0,offset,y)
            cables(a,b,dia,.28+dia*11+rnd()*.343)
          }
        }
        previous[side]={base,s:h}
        if(main&&across){
          const y=count%2?9.64:7.83
          cables(point(across,0,.31,y),point(base,0,-.31,y),.032,.247+rnd()*.38)
          if(count%3!==0)cables(point(across,0,.48,y-.072),point(base,0,-.49,y-.072),.018,.338)
        }
        if(district){
          cables(point(base,0,.49*side,5.79),point(base,3.8,3.8*side,4.38),.034,.24)
          cables(point(base,0,.47*side,7.83),point(base,-6.11,3.4*side,4.916),.019,.35)
        }
        across=base
      }
    }
    if(main)for(let s=start+9.4;s<end;s+=22.438){
      for(const side of [-1,1]){
        const at=s+(side>0?.73:0),v=r.sample(at)
        if(r.onBay(at,side,1.5))continue
        const p=point(v,0,side*(r.half+.39),.099)
        add('lantern',p,v.heading-side*Math.PI/2,unit,0xffffff,{limit:2})
      }
    }
    for(let s=start+11;s<end;s+=48+rnd()*56){
      const p=r.sample(s)
      if(urban(r.i,s)||r.tunnel(s)>.01||r.onBay(s,0,7)||r.bridge(s)||Math.abs(p.curve)<.016)continue
      const side=-Math.sign(p.curve)
      add('convex',point(p,0,(r.half+.81)*side,-.013),p.heading-side*1.58-.36)
    }
  }
  for(const lot of map.lots){
    for(const i of [-1,1])add('trafficCone',point(lot.p,i*(lot.span-.67),lot.sign*(lot.depth-1.5)),lot.p.heading)
  }
}
function foundation(soup,site,lod){
  const a=site.pad
  const t=site.street,dist=site.distant?3.65:1.67
  const p={...a,y:a.y-dist}
  soup.box(p,a.w*2+.084,dist+.006,a.d*2+.187,0x786e62)
  if(t){
    const {outer,sign,shop,rd,id}=t
    const walk=rd+(id===24||id===26?1.87:1.46)
    const w=outer-walk+.221
    if(w>.032){
      const u=point(a,a.d+w*.5-.10,0,-.557)
      soup.box({...a,...u},a.w*2+(shop?.22:.12),.557,w,shop?0x998d81:0x7a746b)
    }
    if(!shop&&lod<2){
      const at=a.d+w-.294
      for(const k of [-1,1]){
        const p=point(a,at,k*(a.w*.52+.862),-.54)
        const size=a.w*.965-1.72
        soup.box({...a,...p},size,1.164,.195,0x827e75)
        soup.box({...a,...p,y:p.y+1.164},size+.027,.074,.245,0x595751)
        const q=point(a,at,k*1.82,-.39)
        soup.box({...a,...q},.324,1.658,.358,0x736966)
      }
    }
  }
}
export function town(ctx){
  const {map,kit,q}=ctx,tiles=new Map,bins=new Map
  const into=p=>{
    const k=key(p.x,p.z)
    let t=tiles.get(k)
    if(!t)tiles.set(k,t={objects:[],wires:[],signs:[]})
    return t
  }
  const add=(name,p,az,scale=unit,tint=0xffffff,props={})=>{
    into(p).objects.push({name,p,az,scale,tint,limit:1,...props})
    bins.set(name,(bins.get(name)||0)+1)
  }
  const estate=parcels(ctx,add)
  planting(ctx,add,into,estate)
  const board=guideBoards(ctx),wire=utility(ctx)
  for(const slot of board.slots)into(slot.p).signs.push(slot)
  const junction=streetside(ctx,add)
  const surface=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  function build(group,k,lod){
    const row=tiles.get(k),solid=new Soup(),inst=new Instances()
    for(const obj of row.objects){
      if(obj.limit<lod)continue
      const {name,p,az,scale,tint,pad,distant}=obj
      const detail=distant?Math.min(2,lod+1):lod
      kit.place(inst,name,detail,p,az,...scale,tint)
      if(pad)foundation(solid,obj,lod)
    }
    inst.flush(group,kit.material,'街並み',lod===0,lod<2,true)
    if(lod<2)board.make(row.signs,group,solid)
    wire.build(group,row.wires,lod)
    solid.mesh(group,surface,'街角',lod===0,lod<2,true)
  }
  return {estate,build,bins,tiles,junction,update(p,time,dt){
    wire.resize()
    junction.update(p,time,dt)
  }}
}
