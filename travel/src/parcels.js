import {Grid,azimuth,seed,point,turn,mix,rad,clamp,smooth} from './region.js'
import {urban} from './civil.js'

// Store the oriented lot rather than an axis-aligned box. A row of attached
// shops really can fit down the diagonal shopping street this way.
export const bearing=(p,az)=>({...p,fx:Math.sin(az),fz:-Math.cos(az),bank:0,grade:0,heading:az})
export function away(a,b,padding=.05){
  const dx=a.x-b.x,dz=a.z-b.z
  const c=Math.abs(a.fx*b.fx+a.fz*b.fz),s=Math.abs(a.fx*b.fz-a.fz*b.fx)
  return Math.abs(dx*a.fx+dz*a.fz)>a.d+b.d*c+b.w*s+padding||
    Math.abs(dz*a.fx-dx*a.fz)>a.w+b.w*c+b.d*s+padding||
    Math.abs(dx*b.fx+dz*b.fz)>b.d+a.d*c+a.w*s+padding||
    Math.abs(dz*b.fx-dx*b.fz)>b.w+a.w*c+a.d*s+padding
}
function lotEdge(p,x,z){
  const dx=x-p.x,dz=z-p.z
  return Math.max(Math.abs(dx*p.fx+dz*p.fz)-p.d,Math.abs(dz*p.fx-dx*p.fz)-p.w)
}
const sw=[7.33,6.48,8.72,6.71,9.51,8.36,10.17]
const sd=[8.35,8.15,9.68,8.46,7.98,8.92,7.01]
const palette=[0xfff4e9,0xd6c7af,0xdbc1ab,0xedede4,0xb9c8c4,0xe5e1d7,0xfffcf1,0xc0b8b4,0xaca094,0xebdcc3]
export const market=i=>i===24||i===26||i===28||i===16
const nearMall=i=>market(i)||i===8||i===27||i===12
export function parcels(ctx,add){
  const {terrain,map}=ctx,tr=map.tracks
  const footprints=new Grid(28),all=[]
  function intrudes(x,z,d){
    const t=tr.at(x,z)
    return t>tr.start-15&&t<tr.end+15&&Math.abs(tr.side(x,z))<d+3.25
  }
  const free=(x,z,margin=0)=>{
    if(intrudes(x,z,margin))return false
    for(const p of footprints.at(x,z))if(lotEdge(p,x,z)<margin)return false
    return true
  }
  function reserve(a){
    footprints.add(a,a.x,a.z,a.x,a.z,Math.hypot(a.w,a.d)+6)
    all.push(a)
  }
  function build(name,p,angle,w,d,scale,y,depth,colour,meta={}){
    const a={...bearing(p,angle),w:w*.5,d:d*.5,...meta}
    if(intrudes(a.x,a.z,Math.hypot(a.w,a.d)))return
    if(!meta.fixed){
      for(const t of footprints.at(p.x,p.z))if(!away(a,t))return
      const pads=meta.distant?1.26:.37
      for(const along of [-a.d,a.d])for(const side of [-a.w,a.w]){
        const b=point(a,along,side)
        if(!terrain.free(b.x,b.z,pads))return
      }
      if(!terrain.free(a.x,a.z,Math.min(a.d,a.w)+pads))return
    }
    reserve(a)
    add(name,a,angle,[scale,y,depth],colour,{pad:a,limit:2,...meta})
    return a
  }
  // The door face of the store is just beyond the raised edge of the lot.
  for(const l of map.lots){
    const {p,sign,depth}=l
    const az=p.heading-sign*Math.PI/2
    if(l.id==='mart'||l.id==='shop'){
      const scale=l.id==='mart'?1:.909
      const c=point(p,0,sign*(depth+6.56*scale),-.025)
      build('konbini',c,az,18.64*scale,10.44*scale,scale,scale,scale,0xffffff,{fixed:true})
      for(let i=0;i<2;i++)add('machine',point(p,-sign*(10.19*scale+1.16*i),sign*(depth+1.0),.008),az,[1,1,1],i?0xd34836:0xf4f0e8)
    }
    if(l.id==='station'){
      const c=point(p,0,sign*(depth+5.24),-.013)
      build('shop1',c,az,9.25,8.1,1.41,1.48,1,0xf4e1c4,{fixed:true})
      for(const k of [-1,1]){
        const c=point(p,k*10.6,sign*(depth+6.05),-.016)
        build('home2',c,az,11.6,9.1,1.15,1.2,1.3,0xfdf3de,{fixed:true})
      }
    }
    if(l.id==='deck'){
      const a=point(p,sign*19.27,sign*19.35,-.427)
      add('shelter',a,267*rad,[1,1,1],0xffffff,{limit:2})
      reserve({...bearing(a,267*rad),d:2.63,w:5.52})
    }
    if(['oishi','lake','pass','deck','quay','oike','birch','village'].includes(l.id)){
      for(let k=-1;k<=1;k+=2){
        const a=point(p,k*(l.span-2.84),sign*(depth+.73))
        add('bench',a,az+Math.PI)
      }
    }
    if(['forest','station','pass','village','oike'].includes(l.id)){
      for(let j=0;j<2;j++){
        const a=point(p,(l.span-2-j*1.2)*-sign,sign*(depth+.56),.038)
        add('machine',a,az,[1,1,1],j?0xbfd4ed:0xe8493a)
      }
    }
  }
  const gate=map.edges[14]
  const p=gate.sample(gate.length-29.9)
  add('torii',p,p.heading,[1.043,1.004,1],0xffffff,{limit:2})
  for(const a of [-1,1]){
    const t=point(p,0,5.85*a)
    reserve({...bearing(t,p.heading),w:1.37,d:1.69})
  }
  // Front row: rationalise the irregular footprints where a widened curve,
  // shop frontage, footway, railroad or full turning circle needs clearance.
  for(const road of [...map.roads].sort((a,b)=>Number(nearMall(b.i))-Number(nearMall(a.i)))){
    const i=road.i,main=market(i)
    const rnd=seed((73189*i+237)*343)
    if([19,23,35].includes(i))continue
    for(const sign of [-1,1]){
      let s=road.startCut+1.15
      const limit=road.length-road.endCut-.82
      let last=-1
      while(s<limit-5){
        const district=urban(i,s),ped=main||i===8
        const rural=!district&&i!==19&&i!==35
        const val=rnd(),q=rnd()
        let k=(nearMall(i)?rnd()<(main?.956:.767):district?rnd()<.277:rnd()<.145)?Math.floor(rnd()*4):4+Math.floor(rnd()*3)
        if(k===last)k=k<4?(k+1)%4:4+(k-3)%3
        const shop=k<4
        const x=mix(.908,1.23,rnd()),y=mix(.949,1.092,rnd()),z=mix(.865,1.07,rnd())
        const w=sw[k]*x,d=sd[k]*z,space=shop?(k===1?1.07:.27)+rnd()*(main?.46:1.2):2.49+rnd()*2.81
        const at=s+w*.5
        s+=w+space
        if(s>limit+1.5||road.bridge(at)||road.tunnel(at)>.01||road.onBay(at,sign,w*.5+2))continue
        if(district&&val>(ped?.988:i===38?.53:.804))continue
        const setback=shop?(ped?2.16:2.46)+rnd()*(main?.412:1.484):3.07+rnd()*4.25
        const t=road.sample(at)
        if(rural){
          const q=point(t,0,sign*19)
          if(ctx.relief.cover(q.x,q.z)!==50||val>.40)continue
        }
        if(Math.abs(t.curve)>.021)continue
        const outer=road.half+setback
        const a=point(t,0,sign*(outer+d*.5))
        a.y=t.y+sign*t.bank*outer+(district?.083:.016)
        if(terrain.water(a.x,a.z).sdf(a.x,a.z)<d*.65)continue
        const front=t.heading-sign*Math.PI/2
        const tint=palette[Math.floor(q*palette.length)]
        const meta={street:{t,sign,shop,outer,rd:road.half,id:i}}
        const b=build(shop?'shop'+k:'home'+(k-4),a,front,w,d,x,y,z,tint,meta)
        if(b){
          last=k
          if((shop&&rnd()<.119)||!shop&&rnd()<.054){
            const v=point(t,(rnd()-.5)*w*.61,sign*(outer-.63),district?.111:.068)
            add('machine',v,front,[.955,1,.955],rnd()<.45?0xe34932:0xf0f6f3)
          }
        }
      }
    }
  }
  const rnd=seed(731347)
  // Second row: use the real orientation, location and size of OSM buildings.
  let survey=0
  for(const [x,z,w,d,axis,levels] of map.db.blocks){
    if(!free(x,z,2.7)||!terrain.free(x,z,Math.max(6,Math.min(w,d)*.45)))continue
    const a=terrain.survey(x,z)
    if(a&&a.d2<16*16)continue
    const az=axis+Math.PI*.5
    const near=a&&a.d2<29*29
    const aim=near?azimuth(-a.ax,-a.az):az
    const front=Math.cos(az-aim)<0?az+Math.PI:az
    const k=levels>2||w>14||d>14?2:4+Math.floor(rnd()*3)
    const scale=clamp(.928*w/sw[k],.705,2.5)
    const sz=clamp(.89*d/sd[k],.73,2.27)
    const sy=levels>2?clamp(levels/3,.93,2.43):.928+rnd()*.21
    const y=terrain.land(x,z,4)-.272
    const col=palette[Math.floor(rnd()*palette.length)]
    const g=build(k<4?'shop'+k:'home'+(k-4),{x,y,z},front,scale*sw[k],sz*sd[k],scale,sy,sz,col,{distant:true})
    if(g)survey++
  }
  terrain.court=(x,z,y)=>{
    for(const a of footprints.at(x,z)){
      const dist=lotEdge(a,x,z)
      if(dist<3.66)y=mix(y,Math.min(y,a.y-.19),smooth(3.66,-.65,dist))
    }
    return y
  }
  return {footprints,all,free,survey}
}
