import * as T from 'three'
import {barrier} from '../../src/galvanized.js'
import {point,turn,mix,clamp,seed,smooth,lotDistance} from './region.js'
import {Soup,colour} from './graphics.js'
import {asphaltSet} from './asphalt.js'
export const width=192
export const cell=(i,j)=>i+j*8192
export const key=(x,z)=>cell(Math.floor(x/width),Math.floor(z/width))
export const urban=(i,s)=>[1,3,5,6,7,8,10,11,12,13,14,16,17,21,22,24,25,26,27,28,29,30,36].includes(i)
  ||i===0&&(s<1500||s>11800)||i===2&&(s<520||s>1180)||i===9||i===38||i===18
function prepare(ctx){
  const {map}=ctx,tiles=new Map
  const bucket=(p)=>{
    const k=key(p.x,p.z)
    let a=tiles.get(k)
    if(!a)tiles.set(k,a={sections:[],lots:[],nodes:[],cross:[]})
    return a
  }
  for(const node of map.nodes){
    bucket(node).nodes.push(node)
  }
  for(const r of map.roads){
    const low=r.startCut,hi=r.length-r.endCut
    const ss=[low,...r.path.filter(p=>p.s>low+.18&&p.s<hi-.18).map(p=>p.s),hi]
    // Densify the crosswalks to keep signed distance interpolation local.
    for(const s of [low+3.15,low+6.5,hi-6.5,hi-3.15])if(!ss.some(t=>Math.abs(s-t)<.38))ss.push(s)
    ss.sort((a,b)=>a-b)
    for(let j=1;j<ss.length;j++){
      const m=r.sample((ss[j-1]+ss[j])*.5)
      bucket(m).sections.push({r,s:ss[j-1],t:ss[j],j})
    }
  }
  for(const p of map.lots)bucket(p.p).lots.push(p)
  for(const a of map.db.crossings)bucket({x:a[2],z:a[3]}).cross.push(a)
  return tiles
}
function sight(map,r,s){
  const a=s-r.startCut,b=r.length-r.endCut-s
  if(a<=b)return map.nodes[r.a].signal?Math.min(a,20):20
  return map.nodes[r.b].signal?40-Math.min(b,20):20
}
function normal(p){
  const n=new T.Vector3(-p.fx*p.grade+p.fz*p.bank,1,-p.fz*p.grade-p.fx*p.bank)
  return n.normalize()
}
function ribbon(road,map,r,a,b){
  const h=r.half
  const solid=[0,4,10,12,14,16,17,19,24,26,28,33,34,35].includes(r.i)
  const ink=solid?2:r.half>3.45?1:0
  const f=road.vertices.length/3
  for(const p of [a,b]){
    const n=normal(p)
    const dist=sight(map,r,p.s)
    const roof=r.tunnel(p.s)
    for(const side of [-h,h]){
      road.dot(point(p,0,side),side,p.s,0xffffff,n)
      road.custom.push(h,ink,dist,roof)
    }
  }
  road.id.push(f,f+1,f+2,f+1,f+3,f+2)
}
function junction(soup,kerb,node) {
  const list=node.links,n=list.length
  if(n===1){
    const p=list[0].ends.p,r=list[0].r
    const a=point(p,-1,-r.half-.76),b=point(p,-1,r.half+.76)
    kerb.beam({...a,y:a.y+.56},{...b,y:b.y+.56},.34,.37,0x858582)
    for(let i=-3;i<=3;i++){
      const x=point(p,-1,i*1.1)
      kerb.beam(x,{...x,y:x.y+1.12},.14,.14,0xbcb09a)
    }
    return
  }
  const ring=node.ring
  const k=soup.vertices.length/3
  for(const p of [node,...ring]){
    soup.dot(p,p.x-node.x,p.z-node.z,0xffffff,{x:0,y:1,z:0})
    soup.custom.push(28,-1,8,0)
  }
  for(let i=0;i<ring.length;i++)soup.id.push(k,k+(i+1)%ring.length+1,k+i+1)
}
function lotPaving(road,kerb,l){
  const p=l.p,side=l.sign,w=l.span,h=l.depth
  const len=h-1.18
  // The approach extends under the carriageway. A separate concrete return
  // covers the outside of the pad. Slots occupy only the back five metres.
  for(const a of [1.2,len-5.5,len,h]){
    const i=road.vertices.length/3
    const b=a===1.2?-.15:a===len-5.5?1.2:a===len?len-5.5:len
    for(const pos of [b,a])for(const s of [-side*w,side*w]){
      const q=point(p,s,pos*side,pos<5?-.033:-.007)
      road.dot(q,s,len-pos,0xffffff,{x:0,y:1,z:0});road.custom.push(w,-2,(l.id==='deck'||l.id==='oishi')?0:1,0)
    }
    road.id.push(i,i+2,i+1,i+2,i+3,i+1)
  }
  for(let j=-Math.floor((w-2)/2.65);j<=Math.floor((w-2)/2.65);j++){
    if((l.id==='deck'||l.id==='oishi')&&Math.abs(j)<2)continue
    const a=point(p,j*2.65-.7,side*(h-1.93),-.014)
    const b=point(p,j*2.65+.7,side*(h-1.93),-.014)
    kerb.beam({...a,y:a.y+.065},{...b,y:b.y+.065},.165,.14,0x97948c)
  }
  const v=point(p,0,side*h,.04)
  kerb.beam(point(p,-w,side*h,.04),point(p,w,side*h,.04),.218,.131,0x9c998f)
}
// Continuous coordinates across segment boundaries for expansion joints,
// storm drains and tactile guide blocks. Kind 0 is a gravel shoulder.
function skirt(soup,a,b,side,x,y,z,w,c,kind=0){
  const i=soup.dot(point(a,0,x*side,z),a.s,0,c)
  soup.dot(point(b,0,x*side,z),b.s,0,c)
  soup.dot(point(b,0,y*side,w),b.s,y-x,c)
  soup.dot(point(a,0,y*side,w),a.s,y-x,c)
  for(let v=0;v<4;v++)soup.custom.push(y-x,kind,side,0)
  soup.tris(i,side>0)
}
function sidewalks(g,apron,p,a,b,x,y,outer,lift,c,tactile){
  const q=(a,dx,h)=>point(a,0,dx*p,h)
  const u=q(a,x,-.35),v=q(b,x,-.35),U=q(a,x,lift),V=q(b,x,lift)
  g.quad(u,v,V,U,0x867f77,1,1,p>0)
  skirt(apron,a,b,p,x,y,lift,lift,0xb6b1a6,1)
  g.quad(q(a,y,lift),q(b,y,lift),q(b,y,lift-.016),q(a,y,lift-.016),0x685e50,1,1,p>0)
  skirt(apron,a,b,p,y,outer,lift-.016,lift-.027,c,tactile?3:2)
  g.quad(q(a,outer,lift-.027),q(b,outer,lift-.027),q(b,outer,-.59),q(a,outer,-.59),0x77766e,1,1,p>0)
}
function infrastructure(set,r,a,b,j,full,city){
  const {kerb,civil,lamps,steel,apron}=set
  const s=(a.s+b.s)*.5,wide=r.half,gap=Math.min(s-r.startCut,r.length-r.endCut-s)
  const bridge=r.bridge(s),tunnel=r.tunnel(s)>.20
  const ss=b.s-a.s
  const extra=(p,side,h)=>point(p,0,side,h)
  if(tunnel){
    const half=wide+.69
    const steps=full?10:6
    const u=a.s*.21,v=b.s*.21
    let prev
    for(let i=-1;i<=steps+1;i++){
      const theta=clamp(i/steps)*Math.PI
      const d=-Math.cos(theta)*half
      const h=(i<0||i>steps)?-.66:2.77+Math.sin(theta)*3.58
      const pa=extra(a,d,h),pb=extra(b,d,h)
      if(prev){
        const c=colour(i<=0||i>steps?0xaeaea5:0x797976)
        const k=civil.dot(prev[0],u,i*.47,c)
        civil.dot(prev[1],v,i*.47,c);civil.dot(pb,v,(i+1)*.47,c);civil.dot(pa,u,(i+1)*.47,c)
        civil.tris(k)
      }
      prev=[pa,pb]
    }
    for(const side of [-1,1]){
      const x=side*(wide+.56)
      kerb.beam(extra(a,x,.48),extra(b,x,.48),.23,.128,0xe2decb)
      if(j%3===0&&full){
        const pos=extra(a,side*half*.81,4.57)
        lamps.beam(pos,point({...a,...pos},1.59,0,0),.153,.103,0xf8d7a2)
      }
    }
    return
  }
  if(bridge){
    const d=wide+1.74
    for(const side of [-1,1]){
      const h=d*side
      kerb.quad(extra(a,h,-1.58),extra(b,h,-1.58),extra(b,h,.074),extra(a,h,.074),0x89847b,1,1,side<0)
      skirt(apron,a,b,side,wide,d,.01,.01,0xa3a096,2)
      for(let k=0;k<3;k++){
        const y=.36+k*.427
        kerb.beam(extra(a,h,y),extra(b,h,y),.068,.106,0x777e84,false)
      }
      kerb.beam(extra(a,h,.0),extra(a,h,1.254),.111,.111,0x68747c)
    }
    if(j%10===0)kerb.box({...a,y:a.y-31},4.5,30.25,2.12,0x87847d)
  }
  const route={flat(s,x,h=0){return extra(s===a.s?a:b,x,h)}}
  for(const side of [-1,1]){
    if(r.onBay(s,side,1.55))continue
    if(!bridge&&city){
      const c=(j%5===0?0x9c958b:0x988f86)
      const walk=wide+(r.i===24||r.i===26?1.87:1.46)
      sidewalks(kerb,apron,side,a,b,wide,wide+.164,walk,.104,c,(r.i===24||r.i===26||r.i===28)&&gap>2)
      continue
    }
    if(!bridge){
      const shade=j%7===0?0x847963:0x827968
      skirt(apron,a,b,side,wide,wide+1.08,-.009,-.072,shade)
    }
    const bend=Math.abs(a.curve)>.012
    const exposed=r.i===0||r.i===35||r.i===34||r.i===33||r.i===4
    const rail=gap>5.1&&(bridge||bend||exposed||(r.i===19&&Math.sin(s*.0047)>-.14))
    if(rail){
      const X=side*(wide+.351)
      if(full)barrier(route,steel,lamps,a.s,b.s,X,X,j%4===0,j%2===1)
      else{
        kerb.beam(extra(a,X,.67),extra(b,X,.67),.106,.311,0x8f9697,false)
        if(j%2===0)kerb.beam(extra(a,X,-.297),extra(a,X,.724),.11,.116,0x787e81,false)
      }
    }
  }
}
function builder(ctx,tiles,m,group,k,full){
  const bucket=tiles.get(k)
  if(!bucket)return
  const road=new Soup(),kerb=new Soup(),civil=new Soup(),post=new Soup(),lamps=new Soup()
  const steel={
    p:post.vertices,bar:(a,b,w,d,c)=>kerb.beam(a,b,w,d,c),
    add:(p,u,v,c)=>post.dot(p,u,v,c),strip:(i,n,rev)=>rev?post.id.push(i,i+2,i+1,i+1,i+2,i+3):post.id.push(i,i+1,i+2,i+2,i+1,i+3)
  }
  lamps.bar=(...a)=>lamps.beam(...a)
  const apron=new Soup(),set={road,kerb,civil,post,lamps,steel,apron}
  for(const node of bucket.nodes)junction(road,kerb,node)
  for(const lot of bucket.lots)lotPaving(road,kerb,lot)
  for(const {r,s,t,j} of bucket.sections){
    const a=r.sample(s),b=r.sample(t)
    ribbon(road,ctx.map,r,a,b)
    infrastructure(set,r,a,b,j,full,urban(r.i,(s+t)*.5))
  }
  road.mesh(group,m.road,'国道 • lane',false,true,true)
  kerb.mesh(group,m.kerb,'Road furniture',full,true,true)
  apron.mesh(group,m.apron,'歩道 • 路肩',false,true,true)
  civil.mesh(group,m.civil,'隧道',true,true,true)
  lamps.mesh(group,m.seam,'Way lights',false,false,false)
  post.mesh(group,m.rail,'亜鉛ガードレール',true,true,false)
}
export function roads(ctx){
  const tiles=prepare(ctx),mat=asphaltSet(ctx)
  return {tiles,mat,build:(g,k,detail)=>builder(ctx,tiles,mat,g,k,detail)}
}
