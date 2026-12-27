import {gunzipSync} from 'three/addons/libs/fflate.module.js'
import {bays,places,routeNames} from './places.js'

export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
export const smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)}
export const mix=(a,b,t)=>a+(b-a)*t
export const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const sq=(x,z)=>x*x+z*z
export const azimuth=(x,z)=>Math.atan2(x,-z)
export const rad=Math.PI/180
export const OFFSET=24576, GRID=2049
export function seed(n) {
  let x=n|0
  return ()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>0)/4294967296}
}
export function decodePath(plan){
  const pts=[];let x=0,z=0
  for(let i=0;i<plan.length;i+=2)pts.push({x:(x+=plan[i])*.01,z:(z+=plan[i+1])*.01})
  return pts
}
export function unpack({plan,levels}){
  const db=JSON.parse(new TextDecoder().decode(gunzipSync(plan)))
  const bytes=gunzipSync(levels),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let y=0,offset=0
  for(const r of db.edges){
    r.path=decodePath(r.plan)
    delete r.plan
    for(const p of r.path){
      y+=view.getInt32(offset,true);offset+=4
      p.y=y*.001
    }
  }
  if(offset!==view.byteLength)throw Error('Elevation / plan mismatch')
  db.water.forEach((l,i)=>{l.level=i?981.5:831;l.rings=l.rings.map(decodePath)})
  return db
}
export class Uplands {
  constructor(ground,land) {
    this.land=gunzipSync(land)
    const ab=gunzipSync(ground),n=GRID*GRID
    if(ab.length!==n*2||this.land.length!==n)throw Error('Invalid relief size')
    this.h=new Uint16Array(n)
    for(let k=0;k<n;k++){
      let t=ab[k]|(ab[k+n]<<8)
      t=(t>>1)^-(t&1)
      if(k>=GRID)t+=this.h[k-GRID]
      this.h[k]=t
    }
    for(let m=0;m<n;m+=GRID)
      for(let i=m+1;i<m+GRID;i++)this.h[i]+=this.h[i-1]
  }
  cover(x,z){
    return this.land[clamp(Math.round(z/24)+1024,0,2048)*GRID+clamp(Math.round(x/24)+1024,0,2048)]
  }
  height(x,z){
    const u=clamp(x/24+1024,0,2047.999),v=clamp(z/24+1024,0,2047.999)
    const i=u|0,j=v|0,a=i+j*GRID,b=a+GRID,H=this.h
    return .25*mix(mix(H[a],H[a+1],u-i),mix(H[b],H[b+1],u-i),v-j)
  }
}
const empty=[]
export class Grid {
  constructor(pitch=48){this.m=new Map;this.scale=1/pitch}
  add(value,x0,z0,x1,z1,r=0){
    const q=this.scale
    const left=Math.floor((Math.min(x0,x1)-r)*q),right=Math.floor((Math.max(x0,x1)+r)*q)
    const top=Math.floor((Math.min(z0,z1)-r)*q),bottom=Math.floor((Math.max(z0,z1)+r)*q)
    for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++){
      let k=i+j*65536,list=this.m.get(k)
      if(!list)this.m.set(k,list=[])
      list.push(value)
    }
  }
  at(x,z){return this.m.get(Math.floor(x*this.scale)+65536*Math.floor(z*this.scale))||empty}
}
function enrich(path) {
  for(let i=0;i<path.length;i++){
    const p=path[i],a=path[i-1]||p,b=path[i+1]||p
    p.s=i?a.s+Math.hypot(p.x-a.x,p.z-a.z):0
    const l=Math.hypot(b.x-a.x,b.z-a.z)
    p.fx=(b.x-a.x)/l;p.fz=(b.z-a.z)/l
    p.heading=azimuth(p.fx,p.fz)
  }
}
function grade(path) {
  const total=path.at(-1).s
  for(let i=0;i<path.length;i++){
    const p=path[i],a=path[i-1]||p,b=path[i+1]||p
    p.grade=(b.y-a.y)/(b.s-a.s)
    p.curve=turn(b.heading-a.heading)/(b.s-a.s)
  }
  for(let i=0;i<path.length;i++){
    const p=path[i];let k=0,weight=0
    for(let j=Math.max(0,i-7);j<=Math.min(i+7,path.length-1);j++){
      const q=path[j],w=Math.exp(-((q.s-p.s)**2)/195)
      k+=q.curve*w;weight+=w
    }
    p.bank=clamp(-k*3.5/weight,-.061,.061)*smooth(16,56,Math.min(p.s,total-p.s))
  }
}
export function point(p,along=0,across=0,h=0){
  return {x:p.x+p.fx*along-p.fz*across,y:p.y+(p.grade||0)*along+(p.bank||0)*across+h,z:p.z+p.fz*along+p.fx*across}
}
export class Road {
  constructor(data) {
    Object.assign(this,data)
    this.name=routeNames[this.i]
    const pp=this.path
    enrich(pp);grade(pp)
    this.length=pp.at(-1).s;this.rate=(pp.length-1)/this.length
    this.bays=[];this.lane=this.half*.5
  }
  sample(s,side=0,direction=1) {
    const v=this.path
    s=clamp(s,0,this.length)
    let i=Math.min(v.length-2,Math.floor(s*this.rate))
    while(i>0&&s<v[i].s)i--
    while(i<v.length-2&&s>v[i+1].s)i++
    const a=v[i],b=v[i+1],t=clamp((s-a.s)/(b.s-a.s))
    let fx=mix(a.fx,b.fx,t),fz=mix(a.fz,b.fz,t)
    let norm=1/Math.sqrt(fx*fx+fz*fz)
    fx*=norm;fz*=norm
    const bank=mix(a.bank,b.bank,t)
    return {x:mix(a.x,b.x,t)-fz*side,z:mix(a.z,b.z,t)+fx*side,y:mix(a.y,b.y,t)+bank*side,
      fx:direction*fx,fz:direction*fz,grade:direction*mix(a.grade,b.grade,t),bank:bank*direction,
      heading:azimuth(fx*direction,fz*direction),s,curve:mix(a.curve,b.curve,t)*direction,side,dir:direction,edge:this.i,road:this}
  }
  ref(s){
    let code=''
    for(const [a,b] of this.refs)if(s>=a)code=b
    return code
  }
  tunnel(s){
    for(const [tag,a,b]of this.structures)if(tag==='t'&&s>a-3&&s<b+3)return smooth(-3,8,Math.min(s-a,b-s))
    return 0
  }
  bridge(s){
    for(const [tag,a,b]of this.structures)if(tag==='b'&&s>=a&&s<=b)return true
    return false
  }
  onBay(s,side=0,pad=0){return this.bays.some(v=>(!side||Math.sign(side)===v.sign)&&Math.abs(v.s-s)<v.span+pad)}
  atNode(n){return n===this.a?0:this.length}
}
function makeApron(r,s,sign,span,depth,id){
  const p=r.sample(s),level=p.y
  for(const a of r.path){
    const d=Math.abs(a.s-s)
    if(d>=span+75)continue
    const w=smooth(span+75,span*.74,d)*smooth(0,36,Math.min(a.s,r.length-a.s))
    a.y=mix(a.y,level,w);a.bank*=1-w
  }
  return {edge:r.i,s,sign,span,depth,id,p:{...p,bank:0,grade:0},level}
}
export function lotDistance(l,x,z){
  const {p,span,depth,sign}=l,dx=x-p.x,dz=z-p.z
  const u=dx*p.fx+dz*p.fz,v=sign*(-dx*p.fz+dz*p.fx)
  // Signed distance to a parking pad with mildly rounded outer corners.
  const a=Math.abs(u)-span+2,b=Math.abs(v-depth*.5)-depth*.5+2
  return Math.min(0,Math.max(a,b))+Math.hypot(Math.max(0,a),Math.max(0,b))-2
}
export function nearestIn(items,x,z,prefer=-1,unique=-1){
  let min=Infinity,s0=0,r0=null,side=0,ax=0,az=0,d2=Infinity,seg=null,frac=0
  for(const e of items){
    if(unique!==-1&&unique!==e.road.i)continue
    const p=e.p,t=clamp(((x-p.x)*e.dx+(z-p.z)*e.dz)*e.inv)
    const dx=x-(p.x+t*e.dx),dz=z-(p.z+t*e.dz),d=dx*dx+dz*dz
    const score=d-(e.road.i===prefer?.46:0)
    if(score<min){
      min=score;r0=e.road;seg=e;frac=t
      s0=p.s+t*e.len;d2=d;ax=dx;az=dz
      side=(-dx*e.dz+dz*e.dx)/e.len
    }
  }
  if(!r0)return null
  const y=mix(seg.p.y,seg.q.y,frac)+side*mix(seg.p.bank,seg.q.bank,frac)
  return {edge:r0.i,road:r0,s:s0,side,ax,az,d2,y,seg,frac}
}
function align(node,approach,r,d){
  const p=r.sample(r.atNode(node.i)+d*approach.cut,0,d)
  return {p,l:point(p,0,-r.half),r:point(p,0,r.half)}
}
function makeJunction(node){
  const list=node.links,n=list.length
  for(let i=0;i<n;i++){
    const a=list[i],last=list[(i+n-1)%n],next=list[(i+1)%n]
    const gap=Math.min(Math.abs(turn(last.heading-a.heading)),Math.abs(turn(next.heading-a.heading)))
    a.cut=n===1?0:clamp(4.4+6.85/Math.tan(gap*.5),12.35,19.5)
    a.r[a.dir===1?'startCut':'endCut']=a.cut
    a.ends=align(node,a,a.r,a.dir)
  }
  if(n===1)return
  const ring=[]
  for(let i=0;i<n;i++){
    const u=list[i],v=list[(i+1)%n],a=u.ends,b=v.ends
    ring.push(a.l,a.r)
    const gap=Math.abs(turn(b.p.heading-a.p.heading))
    const curve=Math.max(1,Math.min(u.cut,v.cut)*.281)
    const p=point(a.p,-curve,u.r.half),q=point(b.p,-curve,-v.r.half)
    // Smooth corner returns. All road ribbons end exactly on the polygon.
    for(let j=1;j<=5;j++){
      const t=j/6,w=1-t
      const fn=k=>a.r[k]*w*w*w+3*p[k]*t*w*w+3*q[k]*t*t*w+b.l[k]*t*t*t
      ring.push({x:fn('x'),y:fn('y'),z:fn('z')})
    }
  }
  node.ring=ring
  node.boundary=ring.map((p,i)=>{
    const q=ring[(i+1)%ring.length],u=q.x-p.x,v=q.z-p.z
    return {x:p.x,z:p.z,u,v,inv:1/(u*u+v*v||1)}
  })
}
function inside(j,x,z){
  let odd=false,d2=1e6
  for(const a of j.boundary){
    const dx=x-a.x,dz=z-a.z,t=clamp((a.u*dx+a.v*dz)*a.inv)
    d2=Math.min(d2,sq(dx-a.u*t,dz-a.v*t))
    if((dz<0)!==(dz<a.v)&&dx<a.u*dz/a.v)odd=!odd
  }
  return Math.sqrt(d2)*(odd?-1:1)
}
// Local alignment of the Fujikyu line. Use a single running distance and
// gradient for the train, ballast, crossing deck and the warning clocks.
export function trackData(db,edges){
  const records=db.crossings.map(([i,s,x,z,heading])=>{
    const r=edges[i],p=r.sample(s)
    return {r,i,s,x,z,heading,p,y:p.y}
  }).sort((a,b)=>a.z-b.z)
  const a=records[0],b=records.at(-1)
  const length=Math.hypot(b.x-a.x,b.z-a.z)
  const fx=(b.x-a.x)/length,fz=(b.z-a.z)/length,g=(b.y-a.y)/length
  const base={x:a.x,y:a.y,z:a.z,fx,fz,heading:azimuth(fx,fz),grade:g,bank:0}
  const at=(x,z)=>(x-a.x)*fx+(z-a.z)*fz
  const side=(x,z)=>-(x-a.x)*fz+(z-a.z)*fx
  const sample=s=>({...base,...point(base,s),s})
  for(const o of records){
    o.t=at(o.p.x,o.p.z)
    o.r.crossings??=[];o.r.crossings.push(o)
    for(const p of o.r.path){
      const d=Math.abs(p.s-o.s)
      const v=smooth(31,6,d)*smooth(0,11,Math.min(p.s,o.r.length-p.s))
      if(v>0)p.y=mix(p.y,a.y+at(p.x,p.z)*g,v)
    }
  }
  return {base,at,side,records,sample,start:-258,end:length+243,grade:g}
}
export class Region {
  constructor(db) {
    this.db=db
    this.nodes=db.nodes.map(([x,z],i)=>({x,z,i,links:[]}))
    this.roads=db.edges.map(b=>new Road(b));this.edges=[]
    this.segments=[];this.grid=new Grid(32)
    this.total=0;this.water=db.water
    for(const r of this.roads){
      this.edges[r.i]=r
      this.total+=r.length
      for(const [n,v,d]of [[r.a,r.b,1],[r.b,r.a,-1]]){
        const near=r.sample(r.atNode(n)+d*11,0,d)
        this.nodes[n].links.push({n,to:v,dir:d,r,heading:near.heading})
      }
    }
    this.lots=bays.map(([i,...a])=>{
      const r=this.edges[i],l=makeApron(r,...a)
      r.bays.push(l)
      return l
    })
    this.tracks=trackData(db,this.edges)
    this.padGrid=new Grid(64)
    for(const l of this.lots){
      const q=point(l.p,0,l.sign*l.depth*.5)
      this.padGrid.add(l,q.x,q.z,q.x,q.z,Math.hypot(l.span,l.depth*.5)+50)
    }
    for(const r of this.roads){
      // The lot may fit against a banked uphill. Spread a grade discontinuity
      // into both approaches while holding the two shared junctions fixed.
      if(r.bays.length)for(let repeat=0;repeat<4;repeat++){
        for(const dir of [1,-1]){
          const q=r.path
          for(let k=1;k<q.length-1;k++){
            const i=dir===1?k:q.length-1-k,a=q[i-dir],b=q[i],limit=.127*Math.abs(a.s-b.s)
            b.y=clamp(b.y,a.y-limit,a.y+limit)
          }
        }
        const h=r.path.map(p=>p.y)
        for(let k=1;k<h.length-1;k++)r.path[k].y=h[k]*.6+(h[k-1]+h[k+1])*.2
      }
      grade(r.path)
      if(r.crossings)for(const o of r.crossings)for(const p of r.path){
        const a=this.tracks.base
        p.bank=mix(p.bank,a.grade*(-p.fz*a.fx+p.fx*a.fz),smooth(18,7,Math.abs(p.s-o.s)))
      }
      for(const l of r.bays)for(const p of r.path)
        p.bank*=smooth(l.span*.75,l.span+16,Math.abs(l.s-p.s))
      for(let j=1;j<r.path.length;j++){
        const p=r.path[j-1],q=r.path[j],dx=q.x-p.x,dz=q.z-p.z
        const a={p,q,dx,dz,inv:1/(dx*dx+dz*dz),len:q.s-p.s,road:r}
        this.grid.add(a,p.x,p.z,q.x,q.z,36)
        this.segments.push(a)
      }
    }
    for(const n of this.nodes){
      n.links.sort((a,b)=>a.heading-b.heading)
      n.y=n.links[0].r.sample(n.links[0].r.atNode(n.i)).y
      n.radius=n.links.length===1?0:6.86
      makeJunction(n)
      n.signal=n.links.length>2&&n.links.some(({r})=>r.signal.some(s=>Math.abs(r.atNode(n.i)-s)<20))
      const first=n.links.reduce((a,b)=>a.r.half>b.r.half?a:b)
      for(const e of n.links)e.phase=Math.abs(Math.cos(e.heading-first.heading))>.615?0:1
    }
    this.places=places.map(v=>{
      const road=this.edges[v.edge],p=road.sample(v.s,-road.lane*v.dir,v.dir)
      const lot=this.lots[v.bay],q=lot?point(lot.p,0,lot.sign*(lot.depth-5.7)):p
      return {...v,p,lot,x:q.x,y:q.y,z:q.z}
    })
  }
  find(x,z,prefer=-1,global=false){
    const l=this.grid.at(x,z)
    return nearestIn(global||!l.length?this.segments:l,x,z,prefer)
  }
  // Support is the union of road corridors, junction discs and driveable
  // parking. Project onto the nearest boundary only on an actual incursion.
  surface(x,z,prefer=-1){
    const n=this.find(x,z,prefer),r=n.road
    let gap=Math.sqrt(n.d2)-r.half
    const j=this.nodes[n.s<r.length*.5?r.a:r.b]
    const d= Math.hypot(x-j.x,z-j.z)
    const shape=d<20&&j.boundary?inside(j,x,z):Infinity
    if(shape<gap){
      gap=shape;n.node=j
      n.y=mix(n.y,j.y,smooth(j.radius+4,j.radius*.65,d))
    }
    for(const l of this.padGrid.at(x,z)){
      const a=lotDistance(l,x,z)
      if(a<gap){gap=a;n.bay=l}
      if(a<1.5)n.y=mix(n.y,l.level,smooth(1.5,-.75,a))
    }
    n.gap=gap
    return n
  }
  locate(x,z){
    const [lo,la]=this.db.origin,[a,b]=this.db.scale
    return {lon:lo+x/a,lat:la-z/b}
  }
}
