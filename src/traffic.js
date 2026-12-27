import { clamp,mix,random,angle,smooth } from './route.js'
import { arc,chart,localPose,cut,lightsAt,nextTurn,shiftAt } from './lanes.js'
import { laneCentre,deck } from './streets.js'

const simHz=30,step=1/simHz
export const stopRadius=10.85
export const trafficNames=['关闭','稀疏','日常','繁忙']
const carspec=[
  [2.18,.91,1.02], [2.36,.93,1], [2.365,.996,.94],
  [2.51,1.013,.82], [2.02,.875,.95], [2.36,.93,.98]
]
const dist2=(p,q)=>(p.wx-q.wx)**2+(p.wz-q.wz)**2
const mod=(u,d)=>((u%d)+d)%d
const empty=()=>({redStops:0,passed:0,turns:0,merge:0,changes:0,following:0,contacts:0})

export function playerPose(net,d) {
  const p=localPose(net.current,net.native(d.s),net.dir*d.x,d.yaw+(net.dir<0?Math.PI:0))
  p.speed=d.speed
  p.indicator=d.navTurn||d.signal||0
  p.intent=d.navEdge
  p.crossing=d.navCross
  p.dir=net.dir
  return p
}
export function makeTraffic(graph) {
  let seed=random(2207),density=0,clock=0,ticks=0,carry=0,enabled=false
  let fleet=[],visible=[],local=[],stats=empty()
  const groups=graph.edges.map(()=>[])
  const incoming=graph.nodes.map(()=>[])
  const locks=new Map()
  // Each old IV taper is bidirectional. An entering or exiting car on the
  // right-hand carriageway crosses an opposing through lane at grade.
  const tapers=graph.edges.filter(e=>e.kind==='join'&&e.dir===1).map(e=>{
    const n=e.entry?e.from:e.to
    const through=graph.edges.find(a=>a.kind==='road'&&a.dir===1&&(e.entry?a.from===n:a.to===n))
    return {e,through}
  })
  // Project the human or assisted vehicle onto the same lane reservations
  // as the surrounding cars. Its fence is advisory, never a position clamp.
  const driver={half:2.24,width:.98,fence:Infinity,taperGap:Infinity,taperLead:null}
  function mergeDriver(p) {
    driver.fence=driver.taperGap=Infinity
    driver.taperLead=null
    driver.v=p.speed||0
    driver.edge=null
    if(p.road==null||driver.v<-.1)return
    const ramp=tapers.find(({e})=>e.r.id===p.road&&p.s>=(e.entry?e.from.s:e.to.s-e.length)&&p.s<=(e.entry?e.from.s+e.length:e.to.s))
    if(!ramp)return
    const {e,through}=ramp
    const pos=p.s-(e.entry?e.from.s:e.to.s-e.length)
    const branch=p.intent===e.id||p.intent===e.opposite.id||
      (p.intent==null&&p.x<(p.dir<0?-4.3:-1.63))
    const edge=branch?e:through
    const u=branch?pos:p.s-edge.from.s
    driver.edge=p.dir===-1?edge.opposite:edge
    driver.u=p.dir===-1?edge.length-u:u
    groups[driver.edge.id].push(driver)
  }
  function taperRules(player) {
    mergeDriver(player)
    for(const c of fleet){c.fence=Infinity;c.taperLead=null;c.taperGap=Infinity}
    for(const {e,through} of tapers){
      const turn=groups[e.id], main=groups[through.id], contra=groups[through.opposite.id]
      const reverse=groups[e.opposite.id]
      if(!turn.length&&!reverse.length)continue
      function order(ramp,road,merging){
        for(const a of ramp)for(const b of road){
          const x=merging?a.edge.length-a.u:a.u, y=merging?b.edge.length-b.u:b.u
          if(merging?x>108||y>116:x>34||y>42)continue
          const gap=merging?x-y:y-x, rear=gap<0?b:a, first=gap<0?a:b
          const space=Math.abs(gap)-a.half-b.half
          if(space<rear.taperGap){rear.taperGap=space;rear.taperLead=first}
        }
      }
      order(turn,main,!e.entry)
      order(reverse,contra,e.entry)
      // Reserve the crossing between the two virtual yield lines. If a
      // through driver could not brake comfortably, the turning driver waits.
      const begin=e.entry?23:42,end=e.entry?76:95
      const otherBegin=e.entry?through.length-77:22, otherEnd=otherBegin+56
      // The player has a pneumatic/brake lag and no NPC position clamp.
      // Look far enough ahead for a comfortable stop. An overshoot by a
      // fraction of a metre cannot release an oncoming driver's right of way.
      const steering=turn.includes(driver)&&driver.u<begin+4.4
      const inside=steering&&contra.some(b=>b.u>otherBegin+.015&&b.u<otherEnd)
      const entryLine=a=>begin+(a===driver&&inside?4.4:.015)
      let occupying=turn.some(a=>a.u>entryLine(a)&&a.u<end)
      let blocked=contra.some(b=>b.u<otherEnd&&b.u+.138*b.v*b.v+5+(steering?1.52*b.v:0)>otherBegin)
      // Prevent starvation when several consecutive cars are waiting to cross.
      if(!occupying&&turn.some(a=>a.u>begin-(a===driver?2.24:.6)&&a.u<=entryLine(a)&&a.v<.25)){
        for(const b of contra)if(b.u<=otherBegin-4.99&&b.u+.112*b.v*b.v<otherBegin)
          b.fence=Math.min(b.fence,otherBegin-b.u-5)
        blocked=contra.some(b=>b.u>otherBegin-4.99&&b.u<otherEnd)
      }
      if(occupying){
        for(const b of contra)if(b.u<=otherBegin+.015)b.fence=Math.min(b.fence,otherBegin-b.u)
      }else if(blocked) {
        for(const a of turn)if(a.u<=entryLine(a))a.fence=Math.min(a.fence,Math.max(0,begin-a.u))
      }
    }
    if(driver.edge)groups[driver.edge.id].pop()
    // Hold only approaching vehicles once a gap has been accepted. Vehicles
    // already in the conflict area complete their movement without braking.
    const zone=player.crossing
    if(zone)for(const c of groups[zone.edge]){
      const approach=zone.dir*c.p.s-zone.high
      if(approach>=0)c.fence=Math.min(c.fence,approach)
    }
  }
  const car=(edge,u,id,type)=>{
    const [half,width,factor]=carspec[type]
    const k={id,type,half,width,edge,u,lane:0,passing:0,passDelay:0,lag:0,
      cruise:factor*(.86+.22*seed()),tint:Math.floor(seed()*12),
      v:Math.max(2,Math.min(edge.limit*.79,(edge.length-u)*.27)),
      a:0,stop:false,follow:false,committed:false,turn:0,indicator:0,ignore:false,
      near:true,travel:seed()*150,flash:seed(),braking:false}
    choose(k)
    pose(k)
    return k
  }
  function choose(c) {
    const e=c.edge,opts=e.publicNext
    if(!opts.length)throw new Error('Unconnected public road '+e.id)
    if(opts.length===1)c.next=opts[0]
    else if(e.to.kind==='cross'){
      const straight=opts.find(o=>o.h===e.h)
      const exits=opts.filter(o=>o!==straight)
      c.next=(straight&&seed()<(e.kind==='road'?.59:.41))||!exits.length?straight:
        exits[Math.floor(seed()*exits.length)]
      if(e.kind!=='road'&&opts.some(o=>o.kind==='road')&&seed()<.75)
        c.next=opts.filter(o=>o.kind==='road')[seed()<.5?0:1]??opts[0]
    }else{
      const fork=opts.find(o=>o.kind==='join')
      c.next=fork&&(seed()<((fork.child?.id===4)?.5:.37)) ? fork : opts.find(o=>o.kind==='road')||opts[0]
    }
    c.turn=nextTurn(e,c.next)
    c.committed=false
    c.stop=false
  }
  function pose(c) {
    const e=c.edge
    const off=e.r.id===3?shiftAt(e.r,chart(e,c.u).s,false)-2.65*c.lane:laneCentre
    c.p=arc(e,c.next,c.u,off)
    if(e.r.id===3&&Math.abs(c.lane-c.passing)>.02)c.p.heading+=.119*Math.sign(c.lane-c.passing)
  }
  function reset(value,active=true,player=null) {
    density=clamp(value|0,0,3)
    enabled=active
    fleet=[];visible=[];local=[]
    carry=ticks=clock=0
    locks.clear()
    stats=empty()
    seed=random(2207)
    if(!enabled||!density)return
    const spacing=[Infinity,335,179,106][density]
    for(const e of graph.edges) {
      if(e.private||e.kind==='join')continue
      const gap=e.city ? spacing*.50:spacing
      const n=Math.max(0,Math.floor((e.length-28)/gap+seed()))
      for(let j=0;j<n;j++){
        const d=e.length/n
        const u=clamp(d*(j+.32+.36*seed()),15,e.length-22)
        const type=Math.floor(seed()*(e.city?6:5))
        let c=car(e,u,fleet.length,type)
        // Leave the departure and test loops clear of a close initial overlap.
        if(e.r.id===0&&u<47&&e.dir===1)continue
        fleet.push(c)
      }
    }
    if(player) relocate(player)
  }
  function relocate(player) {
    // Used only for spawning/fast travel. Suppress one overlapping car until
    // separated; moving through a junction never respawns the neighbourhood.
    for(const c of fleet) {
      pose(c)
      c.ignore=dist2(c.p,player)<9*9
    }
    nearby(player)
  }
  function nearby(player){
    visible.length=local.length=0
    for(const c of fleet){
      const dist=dist2(c.p,player)
      if(c.ignore&&dist>23*23)c.ignore=false
      c.near=dist<175**2
      if(c.ignore)continue
      if(dist<362**2)visible.push(c)
      if(dist<26**2 && Math.abs(c.p.y-player.y)<3.8)local.push(c)
    }
  }
  // A directed lane list replaces all-pairs proximity queries. Inspect the
  // next leg as well so queues can propagate back across a junction.
  function leader(c,passing=c.passing) {
    let gap=Infinity,other=null
    const test=(a,z)=>{
      if(c===a || z<=0 || z>gap+6)return
      if(c.edge.r.id===3 && c.edge.length-c.u>352 && a.edge===c.edge && Math.abs(a.lane-passing)>.81 &&
            Math.abs(a.lane-c.lane)>.81 && a.passing!==passing)return
      const d=z-c.half-a.half
      if(d<gap){gap=d;other=a}
    }
    for(const a of groups[c.edge.id]) test(a,a.u-c.u)
    if(c.edge.length-c.u<110) {
      for(const a of groups[c.next.id])test(a,a.u+c.edge.length-c.u)
      // A queue can occupy the common throat even when the following
      // vehicle has chosen a different destination.
      if(c.edge.to.kind==='split')for(const otherEdge of c.edge.to.out){
        if(otherEdge===c.next||otherEdge.h!==c.next.h)continue
        for(const a of groups[otherEdge.id])if(a.u<29)test(a,a.u+c.edge.length-c.u)
      }
    }
    return {gap,other}
  }
  function free(c,side) {
    for(const a of groups[c.edge.id]){
      if(a===c || (a.passing!==side&&Math.abs(a.lane-side)>.55))continue
      const dz=a.u-c.u
      if(dz> -Math.max(13,a.v*.88)&&dz<Math.max(16,c.v*.85))return false
    }
    return true
  }
  function overtake(c,front,player,dt) {
    const r=c.edge.r
    if(r.id!==3||c.edge.kind!=='road')return
    c.passDelay=Math.max(0,c.passDelay-dt)
    const s=c.p.s, open=s>219&&s<r.length-219
    const closing=c.edge.length-c.u<351
    if (!open || closing) {
      if (c.passing && (free(c,0)||c.edge.length-c.u<229)) {
        c.passing=0
        c.passDelay=2
      }
      return
    }
    if (c.passDelay>0 || Math.abs(c.passing-c.lane)>.075)return
    if(!c.passing) {
      const blocked=front.gap<58 && front.gap>7 && front.other && c.cruise*27>front.other.v+1.7
      const slower=player.road===3 && (player.s-c.p.s)*c.edge.dir>12 &&
        (player.s-c.p.s)*c.edge.dir<61 && player.x*c.edge.dir>2.53 && Math.abs(player.speed)<c.v-1.5
      if((blocked||slower|| (c.type===0&&c.u<297))&&free(c,1)) {
        c.passing=1
        c.passDelay=5.2
        stats.changes++
      }
    }else if(free(c,0)) {
      c.passing=0
      c.passDelay=3.5
      stats.changes++
    }
  }
  // An indicated human turn has the same priority as an NPC already
  // entering the box. Cars that have committed always finish first.
  function occupiedByPlayer(c,node,axis,player) {
    if(player.road!==node.r.id||node.kind!=='cross'||Math.abs(node.s-player.s)>34||Math.abs(node.x-player.x)>32)return false
    const p=node.r.sample(node.s)
    const dx=node.pos.x-player.wx,dz=node.pos.z-player.wz
    const forward=dx*Math.sin(player.heading)-dz*Math.cos(player.heading)
    const side=dz*Math.sin(player.heading)+dx*Math.cos(player.heading)
    const delta=player.heading-p.heading
    const dir=Math.round(delta/(Math.PI/2))&3
    const sameAxis=dir%2===axis
    if(dx*dx+dz*dz<10.7*10.7) {
      if(!sameAxis||Math.abs(Math.sin(delta-dir*Math.PI/2))>.24)return true
      return (c.turn<0||player.indicator===-1)&&dir!==c.edge.h
    }
    if(forward<0||forward>Math.max(16,Math.min(31,player.speed*1.32+12))||Math.abs(side)>5.9)return false
    if(!sameAxis)return forward<12 || forward<player.speed*.72
    return dir!==c.edge.h&&(c.turn<0||player.indicator===-1)
  }
  function playerClear(node,dir,turn) {
    if(!density||!enabled||node.kind!=='cross')return true
    const outgoing=(dir+turn+4)%4
    for(const a of incoming[node.id]){
      if(!a.committed||a.edge.h===dir)continue
      if(a.edge.h%2!==dir%2 || a.turn<0 || turn<0)return false
    }
    for(const edge of node.out)for(const a of groups[edge.id]){
      if(a.u<10 && (edge.h%2!==dir%2||turn<0))return false
      if(edge.h===outgoing&&(a.u<13||a.u<20&&a.v<2))return false
    }
    return true
  }
  function mayCross(c,node,axis,player){
    if(occupiedByPlayer(c,node,axis,player))return false
    const lock=locks.get(node.id)
    if(lock&&lock.car!==c&&(lock.axis!==axis||lock.left||c.turn<0))return false
    // Occupancy wins over the nominal clearance time. A car may still be
    // waiting in the box after its phase ended, e.g. behind a slow queue.
    for(const a of incoming[node.id]){
      if(a===c||!a.committed)continue
      if(a.edge.h%2!==axis||a.turn<0||c.turn<0)return false
    }
    for(const edge of node.out)for(const a of groups[edge.id]){
      if(a.u<9 && edge.h%2!==axis)return false
      if(edge===c.next&&(a.u<13||a.u<21&&a.v<3.7))return false
    }
    return true
  }
  // On the curved part of a turn the current tangent can point straight
  // at a car on the far stop line. Only brake for a standing player if
  // the actual swept turn will intersect its footprint.
  function blocksArc(c,p){
    if(!c.turn||!c.committed||Math.abs(p.speed)>.24)return true
    const fx=Math.sin(p.heading),fz=-Math.cos(p.heading)
    const end=c.edge.length+cut
    for(let u=c.u;u<=end+6;u+=.625){
      const a=u<=end?arc(c.edge,c.next,u):arc(c.next,null,cut+u-end)
      const x=a.wx-p.wx,z=a.wz-p.wz
      const sx=Math.sin(a.heading),sz=-Math.cos(a.heading)
      const ct=Math.abs(sx*fx+sz*fz),st=Math.abs(sx*fz-sz*fx)
      if(Math.abs(x*fx+z*fz)>2.55+c.half*ct+c.width*st||
         Math.abs(z*fx-x*fz)>1.19+c.half*st+c.width*ct||
         Math.abs(x*sx+z*sz)>c.half+2.55*ct+1.19*st||
         Math.abs(z*sx-x*sz)>c.width+2.55*st+1.19*ct)continue
      return true
    }
    return false
  }
  function updateCar(c,player,dt,wet) {
    const e=c.edge,n=e.to,remain=e.length-c.u
    let goal=e.limit*c.cruise*(1-.15*wet)
    let front=leader(c)
    overtake(c,front,player,dt)
    if(c.passing&&remain>352)goal+=3
    let gap=front.gap, lead=front.other?.v??100
    if(c.taperGap<gap){gap=c.taperGap;lead=c.taperLead.v}
    if(c.fence<100)goal=Math.min(goal,Math.sqrt(6.8*Math.max(0,c.fence)))
    if(c.near&&!c.ignore&&Math.abs(c.p.y-player.y)<3.2){
      const dx=player.wx-c.p.wx,dz=player.wz-c.p.wz
      const fx=Math.sin(c.p.heading),fz=-Math.cos(c.p.heading)
      const z=dx*fx+dz*fz,side=dz*fx-dx*fz
      const heading=angle(player.heading-c.p.heading)
      const clearance=c.width+1.04+.76*Math.abs(Math.sin(heading))
      if(z>.05&&z<72&&z-c.half-2.27<gap&&Math.abs(side)<clearance&&blocksArc(c,player)){
        gap=z-c.half-2.27
        lead=Math.max(0,player.speed*Math.cos(heading))
      }
    }
    // Blend the comfort headway with a hard braking-distance envelope.
    const follows=gap<Math.max(10,c.v*1.75+8)&&(lead<goal+1)
    if(follows&&!c.follow)stats.following++
    c.follow=follows
    if(gap<110){
      goal=Math.min(goal,Math.max(0,lead+.68*(gap-2.3-1.13*c.v)),Math.sqrt(Math.max(0,lead*lead+7.3*(gap-2.2))))
      if(gap<1.8)goal=Math.min(goal,Math.max(0,lead-1))
    }
    if(remain<105)goal=Math.min(goal,Math.sqrt((c.turn ? 5.7 : c.next.limit*c.cruise)**2+5.9*Math.max(0,remain-13)))
    if(n.signal){
      const phase=lightsAt(n,clock,e.h%2)
      const dist=remain-stopRadius-c.half-.41
      if(!c.committed&&dist<72) {
        const green=phase===1||(phase===2&&dist<c.v*c.v/9&&c.v>3)
        const allow=green&&mayCross(c,n,e.h%2,player)
        if(allow&&dist<1.6&&gap>6) {
          c.committed=true
          locks.set(n.id,{car:c,axis:e.h%2,left:c.turn<0,until:clock+(c.turn?4.8:2.82)})
          stats.passed++
        }
        if(!allow){
          goal=Math.min(goal,Math.sqrt(Math.max(0,5.9*dist)),Math.max(0,dist*1.82))
          if(!c.stop&&dist<1.61&&c.v<.31&&phase!==1){c.stop=true;stats.redStops++}
        }
      }
    }
    const demand=clamp((goal-c.v)*1.61,-6.7,2.65)
    c.a=mix(c.a,demand,clamp(dt*(demand<0?8:4)))
    c.braking=c.a<-.78||c.v<.5
    c.cap=gap+lead*dt
    c.indicator=c.turn&&remain<36 ? c.turn :
      e.kind==='join'?(e.entry?-1:1) :
      e.r.id===3&&Math.abs(c.lane-c.passing)>.02 ? c.passing?-1:1:0
  }
  function remaining(c){return c.edge.length-c.u}
  function advance(c) {
    const e=c.edge,remain=e.length-c.u
    c.v=Math.max(0,c.v+c.a*step)
    c.lane+=clamp(c.passing-c.lane,-.47*step,.47*step)
    if(c.cap<1.3)c.v=Math.min(c.v,Math.max(0,c.cap-.83)/step)
    let dz=c.v*step
    if(dz>c.fence){dz=Math.max(0,c.fence);c.v=0}
    if(e.to.signal&&!c.committed) {
      const avail=remain-stopRadius-c.half-.22
      if(dz>=avail){dz=Math.max(0,avail);c.v=0}
    }
    c.travel+=dz
    let change=dz
    if(c.turn&&remain<cut) change*=2*cut/((cut-c.turn*laneCentre)*Math.PI*.5)
    c.u+=change
    if(c.u>=e.length+(c.turn?cut:0)){
      if(c.turn)stats.turns++
      if(e.kind==='join')stats.merge++
      c.u-=e.length
      c.edge=c.next
      c.passing=c.lane=0
      choose(c)
    }
  }
  function tick(player,wet) {
    clock+=step;ticks++
    for(const [i,l] of locks)if(clock>=l.until)locks.delete(i)
    for(const g of groups)g.length=0
    for(const list of incoming)list.length=0
    for(const c of fleet){
      groups[c.edge.id].push(c)
      if(remaining(c)<110)incoming[c.edge.to.id].push(c)
    }
    taperRules(player)
    for(const c of fleet){
      // Near 15 Hz, distant 5 Hz, full 30 Hz when in conflict or crossing.
      const rate=(c.near&&dist2(player,c.p)<47*47)||remaining(c)<30||c.edge.kind==='join'||c.fence<95||c.taperGap<42?1:c.near?2:6
      c.lag++
      if(c.lag>=rate||ticks===1||c.edge.r.id===3){updateCar(c,player,c.lag*step,wet);c.lag=0}
    }
    for(const c of fleet){
      advance(c)
      if(c.near||c.id%5===ticks%5||c.edge.kind==='join'||c.edge.r.id===3||c.edge.city||remaining(c)<150||c.u<150)pose(c)
    }
    nearby(player)
  }
  function stepWorld(dt,player,wet=0){
    if(!enabled)return
    carry+=dt
    while(carry>=step){
      carry-=step
      tick(player,wet)
    }
  }
  // Two oriented rectangles, both longitudinal and lateral axes. The reaction
  // is arcade-attenuated so the player can reverse away from a stopped queue.
  function contact(d,net) {
    if(!enabled||!local.length||!density)return
    const player=playerPose(net,d)
    const base=net.sample(d.s),h=base.heading
    const v=d.speed
    const length=d.model?d.spec.length-.049:2.19, width=d.model?d.spec.width-.02:.95
    for(const c of local){
      if(c.ignore||dist2(player,c.p)>32)continue
      const dx=player.wx-c.p.wx,dz=player.wz-c.p.wz
      const a=player.heading,b=c.p.heading
      const f=Math.abs(Math.cos(a-b)),l=Math.abs(Math.sin(a-b))
      let penetration=Infinity,nx=0,nz=0
      function axis(angle,limit){
        const x=Math.sin(angle),z=-Math.cos(angle)
        const u=x*dx+z*dz,depth=limit-Math.abs(u)
        if(depth<penetration){
          penetration=depth;nx=(u>0?1:-1)*x;nz=(u>0?1:-1)*z
        }
      }
      axis(b,c.half+length*f+width*l)
      axis(b+Math.PI/2,c.width+length*l+width*f)
      axis(a,length+c.half*f+c.width*l)
      axis(a+Math.PI/2,width+c.half*l+c.width*f)
      if(penetration<=0)continue
      const closing=c.v*(Math.sin(b)*nx-Math.cos(b)*nz)-v*(Math.sin(a)*nx-Math.cos(a)*nz)
      const depth=penetration+.035
      d.x+=depth*(nx*Math.cos(h)+nz*Math.sin(h))
      d.s+=depth*(nx*Math.sin(h)-nz*Math.cos(h))/Math.max(.64,1-d.x*base.curve)
      if(closing>.32){
        if(!d._impactCool){
          stats.contacts++
          d.hit=clamp(.14+closing*.043)
          d._impactCool=.37
        }
        const parallel=Math.cos(a-b)>.44
        const front=v*(nx*Math.sin(a)-nz*Math.cos(a))<0
        if(front) d.speed*=1-clamp(closing/(Math.abs(v)+.04),.11,1)
        else if(parallel)d.speed=clamp(v+.13*closing,-3,Math.max(3,v))
        if(!parallel||!front)c.v*=.1
        c.a=-3.7
        d.yawRate*=.34
      }
      break
    }
  }
  return {reset,step:stepWorld,contact,relocate,graph,playerClear,driver,
    get cars(){return fleet},get visible(){return visible},get near(){return local},
    get time(){return clock},get density(){return density},get stats(){return stats},get active(){return enabled},
    get remainder(){return carry}}
}
