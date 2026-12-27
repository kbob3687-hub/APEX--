import {Drive} from '../../src/drive.js'
import {lateralLimit,motorForce} from '../../src/cars.js'
import {Navigator,guidePath,along,follow} from './navigation.js'
import {clamp,mix,smooth,turn,rad,azimuth} from './region.js'

export const neutral=Object.freeze({throttle:0,brake:0,handbrake:false,steer:0,boost:false})
export const views=[0,1,5,2,3]
export function signalState(node,phase,time){
  if(!node.signal)return 2
  const t=(time+node.i*13.715+phase*19)%38
  return t<14.6?2:t<17.15?1:0
}
export function railPhase(time,offset=0){
  const t=((time+31-offset/15)%79+79)%79
  return {t,ring:t<19,stop:t>1.8&&t<18.75,arm:smooth(2.25,5.1,t)*(1-smooth(15.65,18.5,t)),position:(t-8.6)*15}
}
export function roadAt(q,head){
  const p=q.road.sample(q.s),a=head-p.heading
  return {grade:p.grade*Math.cos(a)+p.bank*Math.sin(a),bank:p.bank*Math.cos(a)-p.grade*Math.sin(a)}
}
function inverse(d,k,wet){
  const v2=d.speed*d.speed
  const cap=lateralLimit(v2,d.spec)*(1-d.spec.wet*wet)
  const demand=clamp(k*Math.sqrt(v2*v2+(cap/d.spec.corner)**2)/cap,-1,1)
  return Math.sign(demand)*(Math.sqrt(.72**2+1.12*Math.abs(demand))-.72)/.56
}
export function assisted(d,q,input,wet,automatic){
  if(!automatic||q.bay||d.drift>.08||input.handbrake||d.speed<3)return input
  const direct=q.road.sample(q.s)
  const dir=Math.cos(d.course-direct.heading)>0?1:-1
  const delta=turn(direct.heading+(dir<0?Math.PI:0)-d.course)
  const s=q.s,r=q.road,L=r.length,v=d.speed
  const mixin=smooth(3,12,v)*smooth(2,19,Math.min(s,L-s))*smooth(.64,.125,Math.abs(delta))
  if(mixin<.001)return input
  const away=Math.sign(q.side)*smooth(r.half-1.58,r.half-.64,Math.abs(q.side))
  const feed=r.sample(s+dir*v*.235).curve*dir
  const k=feed*.64+2.8*Math.sin(delta)/v-away*dir*2/(v*v)
  const trim=inverse(d,k,wet)*mixin
  const steer=clamp(input.steer*(1-.19*mixin)+trim*(1-.52*Math.abs(input.steer)),-1,1)
  return {...input,steer}
}
function pilot(d,trace,nav,t,wet,grade,traffic){
  const x=d.x,z=-d.s,v=Math.max(0,d.speed),s=follow(trace,x,z)
  const remain=trace.length-s
  const look=clamp(1.55+v*.526,3.62,15.5)
  const p=along(trace,s+look),here=along(trace,s)
  const bearing=azimuth(p.x-x,p.z-z)
  const direction=d.yaw+turn(d.course-d.yaw)*(.92-.27*smooth(5,12,v))
  const to=turn(bearing-direction)
  const c=2*Math.sin(to)/Math.max(look*.69,Math.hypot(p.x-x,p.z-z))
  const steer=inverse(d,c,wet)
  let wanted=here.v*(1-.13*wet)
  let barrier=remain
  trace.pending=null
  for(const stop of trace.stops){
    const delta=stop.s-s
    if(delta< -1||delta>Math.max(78,v*v/6+8))continue
    const state=signalState(stop.node,stop.phase,t)
    if(state===2){stop.clear=undefined;continue}
    if(stop.clear===undefined)stop.clear=state===1&&delta<Math.max(1.6,v*v/8.4+v*.34)&&v>2
    if(state===0&&delta>.04)stop.clear=false
    if(stop.clear)continue
    if(v<1&&delta<5)stop.waited=true
    if(delta<barrier){barrier=delta;trace.pending='signal'}
  }
  if(trace.rail){
    for(const at of trace.rail){
      const train=railPhase(t,at.offset)
      const delta=at.s-s
      if(!train.ring){at.clear=undefined;continue}
      if(at.clear===undefined)at.clear=!train.stop&&delta<v*v/8+v*.32&&v>2
      if(train.stop&&delta>.085)at.clear=false
      if(!at.clear&&delta>=-1&&delta<barrier&&delta<75){
        trace.pending='rail';barrier=delta
      }
    }
  }
  if(traffic){
    const lead=traffic.leader(d)
    if(lead){
      const safe=Math.max(0,lead.gap-v*.95-5.2)
      wanted=Math.min(wanted,Math.sqrt(lead.speed*lead.speed+safe*4.6))
      if(lead.gap<Math.max(12,v*2.14))wanted=Math.min(wanted,Math.max(0,lead.speed+(lead.gap-v*.83-7)*.92))
      if(lead.speed<.32&&lead.gap-5.66<barrier){barrier=lead.gap-5.66;trace.pending='car'}
    }
  }
  if(barrier<88)wanted=Math.min(wanted,Math.sqrt(Math.max(0,5.0*(barrier-1.37))))
  if(barrier<3.1)wanted=Math.min(wanted,Math.max(0,barrier-1.13)*1.43)
  if(trace.error>1.25)wanted=Math.min(wanted,8)
  if(Math.abs(to)>.57)wanted=Math.min(wanted,4.2)
  const stop=barrier<1.67&&v<.59
  const rolling=.68+d.spec.drag*v*v+grade*9.81
  const desire=clamp((wanted-v)*2.65,-6.25,3.55)+rolling
  const force=motorForce(d.spec,d.gear,d.rpm)
  const throttle=stop?0:clamp(desire/Math.max(2,force+.34))
  const brake=stop?0:clamp(-desire/(d.spec.brakes*(1-d.spec.wet*wet)),0,.79)
  trace.waiting=stop
  trace.remaining=remain
  trace.wanted=wanted
  trace.to=to
  const next=nav.path.order[nav.idx]
  trace.indicator=next?.turn&&nav.info?.d<46&&next.turn!=='直行'?Math.sign(next.angle):0
  return {throttle,brake,handbrake:stop,steer,boost:false}
}
export class Traveller {
  constructor(map,sys,model=0){
    this.map=map;this.sys=sys;this.drive=new Drive(model);this.nav=new Navigator(map)
    this.guided=false;this.help=true;this.pad=neutral;this.seconds=0;this.odo=0;this.hits=0
    this.hold=false;this.placed=0;this.message=null;this.traffic=null;this.wet=0
    this.place(map.places[0])
  }
  // Physics in a globally unbounded tangent plane. +x = east, +s = north.
  // Height, roll and limits come from the local road rather than x in Drive.
  place(site,dir=site.dir||1,reset=true){
    const r=this.map.edges[site.edge],p=r.sample(site.s,-dir*r.lane,dir)
    this.teleport(p.x,p.z,p.heading,site.edge,reset)
  }
  teleport(x,z,angle,edge=-1,reset=true){
    const d=this.drive
    this.disengage()
    d.reset(-z,x);d.yaw=d.course=angle
    this.q=this.map.surface(x,z,edge)
    this.pad=neutral;this.hold=false
    this.sys.reset(reset?true:this.sys.running)
    if(reset)this.nav.clear()
    else if(this.nav.goal)this.nav.plan(this.q)
    this.grade=roadAt(this.q,d.yaw)
    this.traffic?.reset()
    this.placed++
  }
  recover(flip=false){
    const {drive:d,q}=this
    let dir=Math.cos(d.yaw-q.road.sample(q.s).heading)>0?1:-1
    if(flip)dir*=-1
    this.place({edge:q.edge,s:clamp(q.s,6,q.road.length-6)},dir,false)
  }
  goto(p,fast=false){
    this.disengage();this.nav.start(this.q,p,fast)
  }
  headingOK(){
    const a=this.nav.path?.order[0]
    if(!a)return true
    return Math.cos(a.road.sample(a.start,0,a.dir).heading-this.drive.yaw)>.10
  }
  engage(){
    const {nav,d,drive,sys}=this
    if(!nav.goal)return '请先在地图上选目的地'
    nav.plan(this.q)
    if(!this.headingOK())return '路线在身后，停稳后按 U 掉头'
    if(this.q.bay&&this.q.d2>42)return '请先驶出停车区，再开启领航'
    const guide=guidePath(this.map,nav.path)
    if(!guide||guide.length<4)return '已在目的地附近'
    guide.rail=[]
    for(const row of nav.path.order)for(const k of row.road.rail){
      if((k-row.start)*row.dir<0||(k-row.end)*row.dir>0)continue
      let best=1e10,c
      for(const p of guide.points)if(p.edge===row.road.i&&Math.abs(p.station-k)<best){best=Math.abs(p.station-k);c=p}
      if(c)guide.rail.push({s:c.s-10.5,offset:row.road.crossings.find(o=>o.s===k).t})
    }
    guide.elapsed=0;nav.trace=guide;this.guided=true;this.hold=false
    if(!sys.running&&!sys.starting)sys.ignition(drive)
    if(drive.gear<0)drive.gear=1
    drive.manual=false
    return ''
  }
  disengage(){
    this.guided=false
    if(this.nav)this.nav.trace=null
    if(this.signal&&this.signal===this.sys.indicator)this.sys.cancel()
    this.signal=0
  }
  // Signed-distance boundary impulse. Body samples cover both axles during
  // a drift, so a reversed car and a sideways car have an equivalent margin.
  constrain(n,dt){
    const d=this.drive,x=d.x,z=-d.s,w=d.spec.width*.86,arm=d.spec.length*.63
    if(n.gap< -w-arm-.15)return n
    const fx=Math.sin(d.yaw),fz=-Math.cos(d.yaw),map=this.map
    let tx=x,tz=z,dist=n.gap+w
    for(const a of [-arm,arm]){
      const u=x+a*fx,v=z+a*fz
      const o=map.surface(u,v,n.edge)
      if(o.gap+w>dist){tx=u;tz=v;dist=o.gap+w}
    }
    if(dist<=0)return n
    const e=.042,dx=map.surface(tx+e,tz).gap-map.surface(tx-e,tz).gap,dz=map.surface(tx,tz+e).gap-map.surface(tx,tz-e).gap
    const mag=Math.hypot(dx,dz)||1,ux=dx/mag,uz=dz/mag
    const power=Math.min(dist+.004,2.5)
    d.x-=power*ux;d.s+=power*uz
    const vx=Math.sin(d.course),vz=-Math.cos(d.course),dot=ux*vx+uz*vz
    const force=dot*d.speed
    if(force>.001){
      const speed=Math.abs(d.speed),headOn=Math.abs(dot)>.925
      if(force>.68&&d._impactCool<=0){
        d.hit=Math.max(d.hit,.12+.88*clamp(force/10))
        d._impactCool=.48;this.hits++
      }
      const t=Math.min(1,force/10),slip=turn(d.yaw-d.course)
      d.speed=Math.sign(d.speed)*Math.max(0,speed-(d._scrape>0?.21:.45)*force-(headOn?speed:.10*t*speed))
      if(speed>.52&&!headOn){
        const outside=azimuth(vx-1.04*dot*ux,vz-1.04*dot*uz)
        const delta=turn(outside-d.course)
        d.course+=delta
        d.yaw=d.course+slip*.52
        d.yawRate*=.18;d.slipAngle=d.yaw-d.course
      }
      d._scrape=.105
    }
    return map.surface(d.x,-d.s,n.edge)
  }
  gates(was,n){
    if(!was.road.crossings||was.edge!==n.edge)return n
    const d=this.drive
    for(const o of was.road.crossings){
      const side=Math.sign(was.s-o.s)
      if(Math.abs(was.s-o.s)<8.23||side*(n.s-o.s)>8.23||!railPhase(this.seconds,o.t).stop)continue
      const p=n.road.sample(o.s+side*8.27,n.side)
      if(Math.abs(d.speed)>1.45){
        d.hit=Math.max(d.hit,clamp(Math.abs(d.speed)/11))
        this.hits++
      }
      d.speed=0;d.x=p.x;d.s=-p.z;d.gear=1
      this.message='道口关闭，请等待列车通过'
      return this.map.surface(d.x,-d.s,n.edge)
    }
    return n
  }
  tick(dt,input=neutral){
    const d=this.drive,sys=this.sys,nav=this.nav,was=this.q
    this.seconds+=dt
    this.traffic?.update(dt)
    const h=this.grade,wet=this.wet*(1-.92*was.road.tunnel(was.s))
    if(this.guided&&(!nav.trace||input.throttle>0||input.brake>0||input.handbrake||Math.abs(input.steer)>.08))this.disengage()
    if(this.guided){
      const trace=nav.trace
      trace.elapsed+=dt
      input=pilot(d,trace,nav,this.seconds,wet,h.grade,this.traffic)
      if(trace.indicator!==this.signal){
        if(trace.indicator)sys.signal(trace.indicator)
        else if(sys.indicator===this.signal)sys.cancel()
        this.signal=trace.indicator
      }
      if(trace.error>5.8||Math.abs(trace.to)>1.78){
        this.disengage();this.message='领航已退出，请接管车辆'
      }else if(trace.remaining<1.8&&Math.abs(d.speed)<.55){
        this.disengage();this.hold=true;this.message='已抵达，停稳后可以打卡'
      }
    }else input=assisted(d,was,input,wet,this.help)
    if(this.hold&&(input.throttle||input.brake||input.boost))this.hold=false
    if(this.hold)input={...neutral,handbrake:true}
    this.pad=sys.step(dt,d,input)
    d.step(dt,this.pad,{free:true,limit:1e7,grade:h.grade,bank:h.bank,wet})
    sys.after(d)
    this.odo+=Math.abs(d.speed)*dt
    if(Math.abs(d.yaw)>Math.PI*2){
      const k=Math.round(d.yaw/(Math.PI*2))*Math.PI*2;d.yaw-=k;d.course-=k
    }
    this.q=this.gates(was,this.constrain(this.map.surface(d.x,-d.s,was.edge),dt))
    if(this.traffic?.contact(d,this.q))this.q=this.constrain(this.map.surface(d.x,-d.s,this.q.edge),dt)
    const g=roadAt(this.q,d.yaw)
    const alpha=1-Math.exp(-dt*26)
    const scale=this.q.bay?0:1
    h.grade=mix(h.grade,scale*g.grade,alpha);h.bank=mix(h.bank,scale*g.bank,alpha)
    if(nav.goal)nav.update(this.q,d.x,-d.s,d.yaw,d.speed,dt)
    if(this.guided&&!nav.trace)this.disengage()
  }
  pose(){
    const d=this.drive,q=this.q,grade=this.grade.grade,bank=this.grade.bank
    const fx=Math.sin(d.yaw),fz=-Math.cos(d.yaw)
    return {x:d.x,y:q.y,z:-d.s,heading:d.yaw,fx,fz,s:q.s,bank,grade,free:true}
  }
  visual(){
    // A rendering view, not a second physics instance.
    const v=this.modelView||(this.modelView=Object.create(this.drive))
    v.x=0;v.course=-this.drive.slipAngle;v.yaw=0
    return v
  }
}
