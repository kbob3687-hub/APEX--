import {clamp, mix, point, turn, azimuth, sq, rad} from './region.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function stage(road,start,end) {
  const dir=end>=start?1:-1
  return {road,start,end,dir,len:Math.abs(end-start),entry:dir>0?road.a:road.b,exit:dir>0?road.b:road.a}
}
// Endpoints can be anywhere on a road, even two points on the 13.6 km arc
// of the same lake. Consider the direct sub-edge AND paths via both ends.
// A multi-graph is required: the lakes each have multiple parallel choices.
export function itinerary(region,from,to,byTime=false){
  const A=region.edges[from.edge],B=region.edges[to.edge]
  const n=region.nodes.length,ds=new Float64Array(n).fill(Infinity),prev=[],done=new Uint8Array(n)
  const cost=a=>a.len/(byTime?a.road.speed/3.6:1)
  let best=Infinity,order=[]
  function candidate(list){
    let score=0
    for(let i=0;i<list.length;i++)score+=cost(list[i])+(i>0&&byTime?3:0)
    if(score<best){
      order=list.filter(a=>a.len>.0001)
      best=score
    }
  }
  if(A===B)candidate([stage(A,from.s,to.s)])
  for(const j of [A.a,A.b]){
    const s=stage(A,from.s,A.atNode(j));ds[j]=cost(s);prev[j]={s,u:-1}
  }
  for(let k=0;k<n;k++){
    let u=-1,t=Infinity
    for(let j=0;j<n;j++)if(!done[j]&&ds[j]<t){u=j;t=ds[j]}
    if(u<0)break
    done[u]=1
    for(const {r,to:v} of region.nodes[u].links){
      if(done[v])continue
      const s=stage(r,r.atNode(u),r.atNode(v))
      const w=cost(s)+t+(byTime?3:0)
      if(w<ds[v]){ds[v]=w;prev[v]={s,u}}
    }
  }
  for(const j of [B.a,B.b]){
    const list=[]
    for(let i=j;i!==-1;i=prev[i].u)list.unshift(prev[i].s)
    list.push(stage(B,B.atNode(j),to.s))
    candidate(list)
  }
  if(!Number.isFinite(best))throw Error('No road to destination')
  let full=0,seconds=0
  for(let i=0;i<order.length;i++){
    const a=order[i],b=order[i+1]
    a.offset=full;full+=a.len
    seconds+=a.len*3.6/a.road.speed
    if(b){
      const after=b.road.sample(b.start+b.dir*Math.min(12,b.len),0,b.dir)
      const before=a.road.sample(a.end-a.dir*Math.min(12,a.len),0,a.dir)
      a.angle=turn(after.heading-before.heading)
      a.turn=Math.abs(a.angle)<.49?'直行':a.angle>0?'右转':'左转'
      a.next=b.road.name
    }
  }
  return {order,length:full,seconds,to,from:{edge:from.edge,s:from.s},byTime}
}
export function routePoint(path,metres,side=0){
  if(!path.order.length)return path.to.p
  const s=clamp(metres,0,path.length)
  let a=path.order[0]
  for(const b of path.order)if(s>=b.offset)a=b;else break
  return a.road.sample(a.start+(s-a.offset)*a.dir,side*a.dir,a.dir)
}
export function routeLine(path){
  const list=[]
  for(const a of path.order){
    list.push(a.road.sample(a.start))
    const points=a.road.path
    for(let i=0;i<points.length;i++){
      const p=points[a.dir>0?i:points.length-1-i]
      if((p.s-a.start)*a.dir>0&&(a.end-p.s)*a.dir>0)list.push(p)
    }
    list.push(a.road.sample(a.end))
  }
  return list
}
export class Navigator {
  constructor(map){this.map=map;this.clear()}
  clear(){this.path=this.goal=this.trace=null;this.remaining=this.progress=0;this.info=null;this.replans=0;this.away=0;this.arrived=false;this.alt=false}
  start(from,to,fast=false){
    this.clear()
    this.goal=to;this.alt=fast
    this.plan(from)
  }
  plan(from){
    const p=itinerary(this.map,from,this.goal,this.alt)
    this.path=p;this.line=routeLine(p);this.remaining=p.length;this.progress=0;this.idx=0
    this.away=0;this.trace=null
  }
  update(q,x,z,heading,speed,dt){
    if(!this.goal)return
    const list=this.path.order
    const d=Math.hypot(x-this.goal.x,z-this.goal.z)
    const nearEnd=d<this.goal.radius+5
    this.arrived=nearEnd&&Math.abs(speed)<.9
    let i=-1,score=1e20
    for(let j=0;j<list.length;j++){
      const a=list[j]
      if(a.road.i!==q.edge)continue
      const m=(q.s-a.start)*a.dir
      const cost=Math.max(-m,m-a.len,0)*38+Math.abs(a.offset+m-this.progress)
      if(cost<score){score=cost;i=j}
    }
    if(i<0){
      if(!nearEnd)this.away+=dt
      if(this.away>.88){this.replans++;this.plan(q)}
      this.info={turn:nearEnd?'到达附近':'重新规划',d,nearEnd,place:this.goal.name}
      return
    }
    const a=list[i]
    this.idx=i
    const done=(q.s-a.start)*a.dir
    this.progress=a.offset+clamp(done,0,a.len)
    this.remaining=this.path.length-this.progress
    const uturn=Math.cos(heading-a.road.sample(q.s,0,a.dir).heading)<-.49
    if(!nearEnd&&(done< -55||done>a.len+26||uturn&&Math.abs(speed)>4))this.away+=dt
    else this.away=0
    const last=i===list.length-1
    this.info={d:nearEnd?d:Math.abs(a.end-q.s),turn:nearEnd?'到达附近':uturn?'前方掉头':last?'沿路行驶':a.turn,
      place:nearEnd||last?this.goal.name:a.next,nearEnd,uturn,dir:a.dir}
    if(this.away>1.3){
      const revised=itinerary(this.map,q,this.goal,this.alt)
      const directs=revised.order[0]?.dir
      // Don't keep requesting an identical U-turn on an unavoidable out-and-back.
      if(done< -55||done>a.len+26||a.dir!==directs){this.replans++;this.plan(q)}
      else this.away=0
    }
  }
}
// Generate the guided driver's left-hand lane as a sequence of targets. The
// car must actually drive these positions. They are never written to Drive.
export function guidePath(map,route){
  const a=[],stops=[],checks=[]
  let length=0
  function put(p,edge,station,max){
    if(a.length){
      const d=distance(p,a.at(-1))
      if(d<.08)return
      length+=d
    }
    a.push({x:p.x,z:p.z,edge,station,s:length,v:max})
  }
  let corner
  for(let i=0;i<route.order.length;i++){
    const row=route.order[i],{road:r,dir,start,len}=row,next=route.order[i+1]
    const angle=Math.abs(row.angle||0)
    const inset=next?Math.min(len*.33,next.len*.33,angle>.35?Math.min(18.85,10.45+Math.tan(angle*.5)*3.16):5):0
    const u=corner?.inset||0,w=len-inset,limit=r.speed/3.6
    if(corner){
      const {p,q,angle,node,approach}=corner,t=r.sample(start+dir*u,-dir*r.lane,dir)
      // Cubic tangents follow the appropriate half of the intersection.
      const handle=Math.min(u*1.16,distance(p,t)*.685/(1+Math.cos(angle*.5)))
      const b=point(p,handle),c=point(t,-handle)
      const check={s:Math.max(0,length+u-approach.cut-7.84),node,phase:approach.phase,cut:approach.cut}
      checks.push(check)
      if(node.signal)stops.push(check)
      for(let j=1;j<=17;j++){
        const v=j/18,f=1-v
        const cube=k=>f*f*f*p[k]+3*f*f*v*b[k]+3*f*v*v*c[k]+v*v*v*t[k]
        put({x:cube('x'),z:cube('z')},v>.5?r.i:q,v>.5?start:route.order[i-1].end,angle>.68?Math.max(3.5,7.7-angle):limit)
      }
    }
    const steps=Math.max(1,Math.ceil((w-u)/2.25))
    for(let j=0;j<=steps;j++){
      const station=start+dir*mix(u,w,j/steps)
      const p=r.sample(station,-dir*r.lane,dir)
      put(p,r.i,station,limit)
    }
    if(next){
      const node=map.nodes[row.exit],approach=node.links.find(it=>it.r===r)
      const p=r.sample(start+dir*w,-dir*r.lane,dir)
      corner={inset,p,q:r.i,angle,node,approach}
    }
  }
  if(a.length<2)return null
  for(let j=0;j<a.length;j++){
    const b=a[j-1]||a[j],p=a[j],c=a[j+1]||a[j]
    p.h=azimuth(c.x-b.x,c.z-b.z)
  }
  a.at(-1).v=0
  for(let j=a.length-2;j>=0;j--){
    const b=a[j-1]||a[j],p=a[j],c=a[j+1]
    p.k=turn(c.h-b.h)/(c.s-b.s)
    const k=Math.abs(p.k)
    p.v=Math.min(p.v,Math.sqrt(4.7/Math.max(k,.0001)),Math.sqrt(c.v*c.v+2*3.1*(c.s-p.s)))
  }
  return {points:a,stops,checks,length,cursor:0,elapsed:0}
}
export function along(trace,s){
  const a=trace.points
  let i=clamp(trace.cursor,0,a.length-2)
  while(i>0&&s<a[i].s)i--
  while(i<a.length-2&&s>a[i+1].s)i++
  const b=a[i],c=a[i+1],f=clamp((s-b.s)/(c.s-b.s))
  return {x:mix(b.x,c.x,f),z:mix(b.z,c.z,f),h:b.h+turn(c.h-b.h)*f,v:mix(b.v,c.v,f),k:mix(b.k||0,c.k||0,f),i}
}
export function follow(trace,x,z){
  const a=trace.points,n=a.length
  let best=1e20,k=0,s=0
  for(let j=Math.max(0,trace.cursor-5);j<Math.min(n-1,trace.cursor+19);j++){
    const p=a[j],q=a[j+1],l=q.s-p.s
    const t=clamp(((x-p.x)*(q.x-p.x)+(z-p.z)*(q.z-p.z))/(l*l))
    const d=sq(p.x+t*(q.x-p.x)-x,p.z+t*(q.z-p.z)-z)
    if(d<best){best=d;k=j;s=p.s+t*l}
  }
  trace.cursor=k;trace.at=s;trace.error=Math.sqrt(best)
  return s
}
