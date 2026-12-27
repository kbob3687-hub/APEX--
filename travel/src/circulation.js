// Fixed-step handed traffic. There are two directed lanes for every road,
// including the two ways round each lake. Turn arcs share the same lane
// centres and stopping lines as the player's route assist.
import {guidePath,along} from './navigation.js'
import {seed,clamp,turn,point,mix,smooth,sq,rad} from './region.js'
import {signalState,railPhase} from './drive.js'
const lengths=[2.22,2.39,2.43,2.66,1.96,2.39]
const reserve=34
const interval=1/24
export const densities=['关闭','清静','日常','繁忙']
function corridors(map){
  const lanes=[],by=new Map
  for(const r of map.roads)for(const dir of [1,-1]){
    const end=dir>0?r.b:r.a,node=map.nodes[end],arm=node.links.find(a=>a.r===r)
    const start=dir>0?0:r.length
    const lane={r,dir,start,node,arm,L:r.length,limit:r.speed/3.6,choices:[],paths:new Map,
      p:s=>r.sample(start+s*dir,-dir*r.lane,dir),along:s=>(s-start)*dir,station:s=>start+s*dir}
    lane.line=lane.L-arm.cut-7.84
    lane.rail=(r.crossings||[]).map(o=>({s:lane.along(o.s)-10.42,t:o.t}))
    lanes.push(lane);by.set(r.i*2+Number(dir<0),lane)
  }
  function find(r,dir){return by.get(r.i*2+Number(dir<0))}
  for(const a of lanes)for(const l of a.node.links){
    if(l.r===a.r)continue
    const b=find(l.r,l.dir)
    const angle=turn(l.heading-a.arm.heading-Math.PI)
    a.choices.push({b,angle,weight:Math.abs(angle)<.56?3.21:1})
  }
  function pick(a,rng){
    if(!a.choices.length)return null
    let n=rng()*a.choices.reduce((sum,c)=>sum+c.weight,0)
    return a.choices.find(c=>(n-=c.weight)<0)||a.choices[0]
  }
  function junction(a,choice){
    if(!choice)return null
    const {b,angle}=choice
    if(a.paths.has(b))return a.paths.get(b)
    const s0=a.station(a.L-reserve),s1=b.station(reserve)
    const order=[{road:a.r,start:s0,end:a.station(a.L),len:reserve,dir:a.dir,angle,exit:a.node.i},
      {road:b.r,start:b.start,end:s1,len:reserve,dir:b.dir}]
    const trace=guidePath(map,{order})
    const crossing=[]
    for(const p of trace.points){
      const near=map.surface(p.x,p.z,p.edge)
      const frame=near.road.sample(near.s)
      const da=p.h-frame.heading
      p.y=near.y
      p.grade=frame.grade*Math.cos(da)+frame.bank*Math.sin(da)
      p.bank=frame.bank*Math.cos(da)-frame.grade*Math.sin(da)
      p.side=near.side
      p.limit=Math.min(map.edges[p.edge].speed/3.6,Math.sqrt(3.13/Math.max(.0001,Math.abs(p.k||0))))
    }
    for(let i=trace.points.length-2;i>=0;i--){
      const p=trace.points[i],t=trace.points[i+1]
      p.limit=Math.min(p.limit,Math.sqrt(t.limit*t.limit+5.4*(t.s-p.s)))
    }
    const arc={trace,length:trace.length,b,angle}
    a.paths.set(b,arc)
    return arc
  }
  return {lanes,find,pick,junction}
}
function cartesian(p){
  p.wx=p.x;p.wz=p.z;p.road=p.edge
  return p
}
function pose(c){
  const lane=c.lane,a=c.arc,h=c.s-lane.L+reserve
  if(!a||h<0){
    const p=lane.p(c.s)
    p.limit=Math.min(lane.limit,Math.sqrt(3.44/Math.max(.0001,Math.abs(p.curve))))
    return cartesian(p)
  }
  const t=along(a.trace,h),lo=a.trace.points[t.i],hi=a.trace.points[t.i+1]
  const f=clamp((h-lo.s)/(hi.s-lo.s))
  const p=f<.5?lo:hi
  return cartesian({x:t.x,z:t.z,heading:t.h,fx:Math.sin(t.h),fz:-Math.cos(t.h),y:mix(lo.y,hi.y,f),edge:p.edge,
    s:lo.edge===hi.edge?mix(lo.station,hi.station,f):p.station,grade:mix(lo.grade,hi.grade,f),
    bank:mix(lo.bank,hi.bank,f),limit:mix(lo.limit,hi.limit,f),side:mix(lo.side,hi.side,f)})
}
function context(lane,arc,s){
  const rem=lane.L-s,dist=lane.line-s
  return {rem,dist,into:reserve-rem,exit:arc?arc.length-(reserve-rem):rem}
}
function resolve(c,net,rng){
  const choice=net.pick(c.lane,rng)
  c.arc=net.junction(c.lane,choice)
  c.indicator=0;c.accepted=false;c.queued=0;c.committed=false;c.cleared=false
}
function nearestAhead(c,cars,player){
  const {p,lane}=c
  let gap=1e4,target=null
  function include(k){
    if(k===c)return
    const dx=k.p.x-p.x,dz=k.p.z-p.z
    if(Math.abs(dx)>88||Math.abs(dz)>88)return
    const along=dx*p.fx+dz*p.fz,across=-dx*p.fz+dz*p.fx
    if(along<.02||along>=gap||Math.abs(across)>12)return
    const same=k.lane===lane&&k.s>c.s&&k.s-c.s<83&&(!k.player||!k.away)
    const next=c.arc&&k.lane===c.arc.b&&k.s<45&&lane.L-c.s<42
    const dot=p.fx*k.p.fx+p.fz*k.p.fz
    const hit=Math.abs(across)<1.88&&along<Math.max(7,Math.min(35,7+c.v*2.1))
    if(!(same||next||hit&&dot>.34||k.player&&hit&&(along<11||dot>.68)))return
    gap=along;target=k
  }
  for(const k of cars)include(k)
  include(player)
  return target?{gap,k:target}:null
}
function playerPose(trav,net){
  const {drive:d,q}=trav,p=trav.pose(),r=q.road
  const dir=(p.fx*q.seg.dx+p.fz*q.seg.dz)>=0?1:-1,lane=net.find(r,dir)
  return {player:true,p,lane,s:lane.along(q.s),away:q.bay&&Math.abs(q.side)>r.half+1||Math.abs(q.side+r.lane*dir)>1.97,
      v:Math.max(0,d.speed),length:d.spec.length}
}
// The length along the actual guided line is also used in hairpins. Tangent
// projections alone mistake oncoming vehicles and cars on the next switchback.
function traceGap(trace,p,limit=83){
  let gap=Infinity,cost=1e9
  for(let i=trace.cursor;i<trace.points.length-1;i++){
    const a=trace.points[i],b=trace.points[i+1],h=b.s-a.s
    if(a.s>trace.at+limit)break
    if(Math.abs(p.x-a.x)>5||Math.abs(p.z-a.z)>5)continue
    const vx=(b.x-a.x)/h,vz=(b.z-a.z)/h
    const dx=p.x-a.x,dz=p.z-a.z,u=clamp(dx*vx+dz*vz,0,h)
    const e=sq(dx-vx*u,dz-vz*u)
    if(e<cost&&e<3.85&&(vx*p.fx+vz*p.fz>.16||a.s-trace.at<12)){
      cost=e;gap=a.s+u-trace.at
    }
  }
  return gap
}
export class Circulation{
  constructor(trav,density=2){
    this.trav=trav;this.map=trav.map;this.net=corridors(trav.map);this.density=density
    this.serial=0;this.reset()
  }
  reset(){
    this.cars=[];this.visible=[]
    this.time=this.trav.seconds;this.remainder=0
    this.rng=seed(22785+this.trav.q.edge*359+Math.round(this.trav.q.s))
    this.owners=new Map();this.priority=new Map()
    this.playerNode=null;this.playerClaim=-100
    this.stats={spawn:0,turns:0,left:0,right:0,signal:0,rail:0,follow:0,pass:0,hits:0,red:0}
    this.timer=0;this.pulse=0
    this.lead=null
    this.fill(true)
    this.visible=this.cars
  }
  set(value){this.density=clamp(value|0,0,3);this.reset()}
  spawn(lane,s,v){
    if(s<1||s>lane.L-1)return
    const rng=this.rng
    const u=rng(),type=u<.22?0:u<.403?1:u<.537?2:u<.702?3:u<.973?4:5
    const c={id:++this.serial,type,tint:Math.floor(rng()*12),lane,s,speed:.775+.181*rng(),
      length:lengths[type],v,flash:rng()*.804,braking:false,reason:null,travel:0}
    resolve(c,this.net,rng)
    c.p=pose(c)
    c.v=Math.min(c.v,c.p.limit*c.speed)
    if(this.cars.some(a=>sq(a.p.x-c.p.x,a.p.z-c.p.z)<9.5**2))return
    this.cars.push(c)
    this.stats.spawn++
  }
  fill(first){
    if(!this.density)return
    const max=[0,11,22,32][this.density],r=this.rng
    const player=playerPose(this.trav,this.net),{p}=player
    const highway=[0,4,15,19,23,32,33,34,35].includes(player.lane.r.i)
    const d=highway?[0,262,176,107][this.density]:[0,154,96,69][this.density]
    // On opening a route, populate both directions around the player. After
    // that, feed traffic from outside the renderer's active neighbourhood.
    if(first){
      for(const dir of [-1,1]){
        const lane=this.net.find(player.lane.r,dir),s=lane.along(this.trav.q.s)
        const approach=dir!==player.lane.dir
        const marks=approach?[-d*.61,-1.82*d,d*1.08]:[d*.818,-d*.89,2.2*d]
        for(const ds of marks){
          const w=s+ds+(r()-.5)*d*.34
          if(w>reserve+1&&w<lane.L-reserve-1&&!lane.rail.some(o=>Math.abs(w-o.s-10)<18))this.spawn(lane,w,lane.limit*.72)
        }
      }
    }
    const rows=[]
    for(const lane of this.net.lanes){
      const path=lane.r.path
      const step=Math.max(4,Math.round(d/6.1))
      for(let i=Math.floor(r()*step);i<path.length;i+=step){
        const a=path[i]
        if(Math.abs(a.x-p.x)>418||Math.abs(a.z-p.z)>418)continue
        const s=lane.along(a.s),delta=sq(a.x-p.x,a.z-p.z)
        if(s<reserve+2||s>lane.L-reserve-3||!lane.choices.length&&s>lane.L-119)continue
        if(delta<(first?54:265)**2||delta>400**2)continue
        if(lane.rail.some(o=>Math.abs(s-o.s-10)<14))continue
        const toward=lane.dir*((p.x-a.x)*a.fx+(p.z-a.z)*a.fz)
        if(!first&&toward< -36)continue
        rows.push({lane,s,weight:r()+(toward>0?.26:0)+(lane.r===player.lane.r?.43:0)})
      }
    }
    rows.sort((a,b)=>b.weight-a.weight)
    for(const {lane,s} of rows){
      if(this.cars.length>=max)break
      if(this.cars.some(t=>t.lane===lane&&Math.abs(t.s-s)<d*.911))continue
      this.spawn(lane,s,lane.limit*.814)
    }
  }
  // On an unprotected junction an uninterrupted platoon must still yield
  // to the head of a waiting side street. Rank legal *fronts* before cars
  // update, so the insertion order in the pool cannot decide right of way.
  waiting(player){
    const votes=this.priority
    votes.clear()
    for(const c of this.cars){
      const lane=c.lane,n=lane.node,dist=lane.line-c.s
      if(dist<0||dist>4.6||!c.arc||c.queued<.42)continue
      if(signalState(n,lane.arm.phase,this.time)!==2)continue
      if(player.lane===lane&&!player.away&&player.s>c.s&&player.s<=lane.line+.25)continue
      if(this.cars.some(k=>k!==c&&k.lane===lane&&k.s>c.s&&k.s<lane.line+.26))continue
      const leader=votes.get(n)
      if(!leader||leader.queued<c.queued)votes.set(n,c)
    }
  }
  signal(c,from,player){
    const {lane,arc}=c,n=lane.node,owner=this.owners.get(n)
    const state=signalState(n,lane.arm.phase,this.time)
    const distance=from.dist
    if(distance<0)return Infinity
    if(!arc)return Math.max(0,from.rem-10)
    let playerClose=false
    if(!player.away&&player.lane!==lane){
      const d=sq(n.x-player.p.x,n.z-player.p.z)
      playerClose=d<11**2||d<21**2&&player.v>1.6&&player.lane.node===n&&signalState(n,player.lane.arm.phase,this.time)!==0
    }
    const inFront=owner&&owner!==c&&owner!==this&&owner.lane===lane&&owner.s<c.s
    if(inFront)this.owners.set(n,c)
    const preferred=!owner&&this.priority.get(n)
    if(owner&&owner!==c&&!inFront||playerClose||preferred&&preferred!==c){
      c.reason='yield';return Math.max(0,distance)
    }
    if(state===2)c.committed=false
    if(state===1&&!c.amber)c.committed=distance<c.v*c.v/9.3+c.v*.34&&c.v>2
    if(state===0)c.committed=false
    c.amber=state===1
    if(state!==2&&!c.committed){
      c.reason='signal';return distance
    }
    if(distance<Math.max(4.3,1.5+c.v*c.v/6.8)&&
        !(player.lane===lane&&!player.away&&player.s>c.s&&player.s<=lane.line+.25)&&
        !this.cars.some(k=>k.lane===lane&&k.s>c.s&&k.s<=lane.line+.25)){
      if(owner!==c)c.granted=this.time
      this.owners.set(n,c)
    }
    return Infinity
  }
  logic(c,player){
    const {v,lane,arc,s,p}=c
    const from=context(lane,arc,s),wet=this.trav.wet
    const old=c.reason
    c.reason=null
    let target=c.speed*p.limit*(1-.13*wet)
    if(from.rem<76&&from.into<0){
      const approach=arc?.trace.points[0].limit||0
      target=Math.min(target,Math.sqrt(approach**2+5.4*(-from.into)))
    }
    if(arc&&from.rem<46&&Math.abs(arc.angle)>.4)c.indicator=Math.sign(arc.angle)
    let stop=from.dist<85?this.signal(c,from,player):Infinity
    for(const o of lane.rail){
      const delta=o.s-s
      if(delta<-.38||delta>=Math.min(stop,93))continue
      const f=railPhase(this.time,o.t)
      if(!f.ring){c.cleared=false;continue}
      if(!f.stop&&delta<v*v/8.3+.26*v&&v>2)c.cleared=true
      if(!c.cleared){stop=delta;c.reason='rail'}
    }
    const lead=nearestAhead(c,this.cars,player)
    if(lead){
      const gap=lead.gap-lead.k.length-c.length-2.95
      const speed=lead.k.v
      if(gap<Math.max(9,v*2.14))target=Math.min(target,Math.max(0,speed+(gap-v*.93)*.63))
      if(gap<stop&&speed<.7){stop=gap;c.reason='follow'}
      else target=Math.min(target,Math.sqrt(speed**2+Math.max(0,5.83*(gap-v*.4))))
    }
    if(stop<92)target=Math.min(target,Math.sqrt(5.53*Math.max(0,stop-.39)),Math.max(0,stop-.12)*1.44)
    if(c.reason!==old&&Object.hasOwn(this.stats,c.reason))this.stats[c.reason]++
    const a=clamp(2.23*(target-v),-6.93,2.021)
    c.braking=a<-.98||target<.18
    c.next=Math.max(0,Math.min(v+a*interval,Math.max(0,stop)/interval))
    c.queued=c.next<.23?c.queued+interval:0
    if(from.dist>0&&this.owners.get(lane.node)===c&&
       (c.reason==='signal'||(c.queued>6&&this.time-(c.granted||0)>6)))this.owners.delete(lane.node)
    c.dist=from.dist
  }
  tick(){
    if(!this.density)return
    this.time+=interval
    const player=playerPose(this.trav,this.net),{p}=player
    let crossing=null
    const trace=this.trav.guided?this.trav.nav.trace:null
    if(trace&&Number.isFinite(trace.at))for(const stop of trace.checks){
      const d=stop.s-trace.at
      if(d>94)break
      if(d< -stop.cut-25)continue
      if(d>player.v*player.v/5.18+14)continue
      if(d>=0&&signalState(stop.node,stop.phase,this.time)===0&&!stop.clear)continue
      if(d>0&&this.cars.some(k=>k.lane===player.lane&&k.s>player.s&&k.s<k.lane.line+.94))break
      const c=this.owners.get(stop.node)
      if(c&&c!==this){
        if(d>=-.98)crossing={gap:d+5.66,speed:0,id:-1}
        break
      }
      if(d>= -stop.cut-24){
        if(this.playerNode&&this.playerNode!==stop.node&&this.owners.get(this.playerNode)===this)this.owners.delete(this.playerNode)
        this.playerNode=stop.node;this.owners.set(stop.node,this);this.playerClaim=this.time
        break
      }
    }
    if(this.playerNode&&this.time-this.playerClaim>.37){
      if(this.owners.get(this.playerNode)===this)this.owners.delete(this.playerNode)
      this.playerNode=null
    }
    this.waiting(player)
    for(const c of this.cars)this.logic(c,player)
    for(const c of this.cars){
      const ds=c.next*interval
      c.v=c.next;c.s+=ds;c.travel+=ds
      const {lane,arc}=c
      if(c.dist>=0&&c.dist<ds&&lane.node.signal&&signalState(lane.node,lane.arm.phase,this.time)===0)this.stats.red++
      if(arc&&c.s>lane.L-reserve+arc.length-17&&this.owners.get(lane.node)===c)this.owners.delete(lane.node)
      if(arc&&c.s>=lane.L-reserve+arc.length){
        c.s+=2*reserve-lane.L-arc.length;c.lane=arc.b
        if(this.owners.get(lane.node)===c)this.owners.delete(lane.node)
        if(Math.abs(arc.angle)>.4){this.stats.turns++;this.stats[arc.angle>0?'right':'left']++}
        resolve(c,this.net,this.rng)
      }
      c.p=pose(c)
      const delta=sq(c.p.x-p.x,c.p.z-p.z)
      if(!c.passed&&delta<14**2&&c.p.fx*p.fx+c.p.fz*p.fz<-.65){this.stats.pass++;c.passed=true}
      if(delta>475**2||!arc&&lane.L-c.s<11)c.gone=true
    }
    this.cars=this.cars.filter(c=>{
      if(c.gone&&this.owners.get(c.lane.node)===c)this.owners.delete(c.lane.node)
      return !c.gone
    })
    this.timer-=interval
    if(this.timer<=0){this.fill(false);this.timer=.84}
    this.visible=this.cars
    this.lead=crossing
    if(this.trav.guided){
      const trace=this.trav.nav.trace
      for(const c of this.cars){
        if(sq(c.p.x-p.x,c.p.z-p.z)>87**2)continue
        const gap=traceGap(trace,c.p)
        if(gap>1&&gap<84&&(!this.lead||this.lead.gap>gap))this.lead={gap,speed:c.v,id:c.id}
      }
    }
  }
  update(dt){
    this.remainder+=dt
    while(this.remainder>=interval-1e-9){this.remainder-=interval;this.tick()}
  }
  // Three horizontal discs approximate the cabin and both axles. The other
  // driver's path remains intact and the player's kinetic energy is reduced
  // only on closing contact. Parked and moving vehicles use the same support.
  contact(d,q){
    if(!this.density)return false
    const fx=Math.sin(d.yaw),fz=-Math.cos(d.yaw),reach=d.spec.length-.962
    let max=0,other,ux=0,uz=0
    const test=c=>{
      const p=c.p,x=d.x-p.x,z=-d.s-p.z
      if(x*x+z*z>30||Math.abs(q.y-p.y)>1.94)return
      const r=.832+d.spec.width*.836
      for(const u of [-reach,0,reach])for(const v of [1-c.length,0,c.length-1]){
        const dx=x+fx*u-p.fx*v,dz=z+fz*u-p.fz*v
        const a=dx*dx+dz*dz
        if(a>=r*r)continue
        const distance=Math.sqrt(a)
        if(r-distance<=max)continue
        max=r-distance;other=c
        ux=distance?dx/distance:-fx;uz=distance?dz/distance:-fz
      }
    }
    for(const c of this.cars)test(c)
    if(this.parked&&q.road.bays.length)for(const c of this.parked)test(c)
    if(!other)return false
    const closing=-(ux*Math.sin(d.course)-uz*Math.cos(d.course))*d.speed
    const impact=closing+other.v*(ux*other.p.fx+uz*other.p.fz)
    if(!other.parked&&impact>.24){other.v=0;other.braking=true}
    if(impact>1.08&&d._impactCool<=0){
      d.hit=clamp(.21+impact*.059)
      d._impactCool=.58;this.stats.hits++
      this.trav.hits++
      this.trav.message='车辆接触，请留出车距'
    }
    if(closing>.01)d.speed=Math.sign(d.speed)*Math.max(0,Math.abs(d.speed)-Math.max(closing*1.22,.62))
    d.x+=ux*(max+.018);d.s-=uz*(max+.018)
    return true
  }
  leader(){return this.lead}
}
