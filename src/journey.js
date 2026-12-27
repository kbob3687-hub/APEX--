import {clamp,smooth,angle,mix} from './route.js'
import {chart,arc,localPose,shiftAt,cut,nextTurn,lightsAt} from './lanes.js'
import {playerPose,stopRadius} from './traffic.js'
import {deck} from './streets.js'
import {motorForce,lateralLimit} from './cars.js'
const {cos,sin,abs,hypot,PI,min,max}=Math

// First eight ids remain compatible with the IV map and drift practice.
export const places=[
  [0,0,'落日岬','沿海起点'],[0,836,'北湾分岔','海岸观景'],[0,1370,'松涛双弯','漂移练习',0],
  [1,185,'星湾港','海港入口'],[4,186,'滨海金融街','都市夜景'],[2,286,'杉岭天路','高山折返'],
  [3,425,'蓝屿高速','跨海长桥',4],[0,5450,'岬角隧道','穿山入海'],
  [4,428.27,'私人车库','取车与换色',-206,1],
  [4,374,'白桅商业街','餐饮与商铺',-73.52],[4,331.82,'栈桥地下车场','B1 停车区',-207,1],
  [4,484,'海风加油站','加油与便利店',-61,0],[4,579,'东岸码头','港口泊位',-153.3,2],
  [4,376,'松荫住宅区','慢行街区',-153.5],[2,454,'天际观景台','山顶停车带',-14.61],
  [0,548,'白帆大桥','跨湾风光'],[0,3670,'山海弯道','环山公路']
].map(([road,s,name,area,x=2.48,h=0],id)=>({road,s,name,area,x,h,id}))
export const home=places[8],summitStop=places[14]
export function location(graph,place) {
  return localPose(graph.net.roads[place.road],place.s,place.x,place.h*PI/2)
}
export function transfer(net,d,place) {
  const dir=place.h===2?-1:1
  net.place(d,place.road,place.s,place.x*dir,dir)
  d.yaw=d.course=place.h===2?0:place.h*PI/2
}
function project(e,p) {
  const x=e.dir>0?e.from:e.to,y=e.dir>0?e.to:e.from
  let u=0
  if(e.kind==='cross')u=p.x-x.x
  else if(e.kind==='join')u=e.entry?p.s-x.s:p.s-y.s+e.length
  else u=(p.s-x.s)*e.scale
  u=clamp(e.dir>0?u:e.length-u,0,e.length)
  const q=chart(e,u,0)
  const score=hypot((q.s-p.s)*(e.r.id===4?deck(q.s,q.x):1),q.x-p.x)
  return {e,u,score,theta:q.theta}
}
function closest(g,p,heading=null,requireH=null) {
  let best=1e9,answer
  for(const e of g.byRoad[p.road]){
    if(requireH!==null&&e.h!==requireH)continue
    const c=project(e,p)
    if(heading!==null)c.score+=12*(1-cos(c.theta-heading))
    if(c.score<best){best=c.score;answer=c}
  }
  return answer
}
// Shortest path over directed lane states. A loop may re-enter its first
// directed edge, so its partially driven starting segment is handled separately.
function shortest(start,goals){
  const best=new Map(), queue=[]
  let winner=null,cost=Infinity
  const accept=(e,u,dist,path)=>{
    for(const goal of goals)if(goal?.e===e&&goal.u>=u&&dist+goal.u-u<cost){
      cost=dist+goal.u-u
      winner={path,last:goal}
    }
    const exit=dist+e.length-u
    if(exit>=cost)return
    for(const o of e.next){
      const penalty=nextTurn(e,o)?7:o.kind==='join'?9:0
      const g=exit+penalty
      if(g>=(best.get(o)??Infinity))continue
      best.set(o,g)
      queue.push({e:o,dist:g,path:path.concat(o)})
    }
  }
  accept(start.e,start.u,0,[start.e])
  while(queue.length){
    queue.sort((a,b)=>b.dist-a.dist)
    const {e,dist,path}=queue.pop()
    if(dist>=cost||dist>best.get(e))continue
    accept(e,0,dist,path)
  }
  return winner
}
function candidates(graph,p){
  const opts=graph.byRoad[p.road].filter(e=>e.kind!=='join').map(e=>project(e,p))
  const score=min(...opts.map(q=>q.score))
  return opts.filter(q=>q.score<score+.06&&(p.mustH==null||p.mustH===q.e.h))
}
export function plan(graph,start,destination,scenic=false,stage=0) {
  const base=graph.net.roads[start.road].sample(start.s)
  const first=closest(graph,start,start.heading-base.heading)
  if(!first)return null
  let uTurn=false
  if(first.e.private&&!first.e.next.length&&!candidates(graph,destination).some(c=>c.e===first.e&&c.u>=first.u)){
    uTurn=true
    Object.assign(first,project(first.e.opposite,start))
  }
  const route=[]
  const stops=scenic ? [{...places[6],mustH:0},{...places[7],mustH:0},{...places[15],mustH:0},
    {...destination,mustH:0}].slice(stage) : [destination]
  let position=first
  const via=[]
  for(const goal of stops){
    const step=shortest(position,candidates(graph,goal))
    if(!step)return null
    if(route.length)route.pop()
    route.push(...step.path)
    position=step.last
    via.push({index:route.length-1,u:position.u,place:goal})
  }
  const points=[],events=[],lights=[],visits=[]
  const exitBay=start.road===2&&abs(start.s-454)<58&&start.x< -5.2
  const exitPump=start.road===4&&abs(start.s-484)<29&&start.x> -70&&start.x< -36&&first.e.kind==='street'
  let distance=0
  for(let i=0;i<route.length;i++){
    const e=route[i],next=route[i+1]
    const left=i&&nextTurn(route[i-1],e)?cut:0
    const corner=nextTurn(e,next)
    const end=i===route.length-1?position.u:e.length+(corner?cut:0)
    const begin=i===0?first.u:left
    const length=end-begin
    const n=max(1,Math.ceil(length/(e.city?1.29:e.kind==='join'?1.89:3.9)))
    let signalSeen=false,notice=false
    for(let j=0;j<=n;j++) {
      const u=mix(begin,end,j/n)
      let lane=e.r.id===3?shiftAt(e.r,chart(e,u).s,0):2.48
      // Open the line slightly before a tight right turn. The front
      // overhang sweeps farther inwards than the car centre at low speed.
      if(corner===1)lane=mix(lane,.957,smooth(e.length-29,e.length-cut,u))
      if(left&&nextTurn(route[i-1],e)===1)lane=mix(lane,.957,smooth(cut+17,cut,u))
      if(!i&&(exitBay||exitPump)) {
        const driveOut=(start.x-e.from.x)*e.dir
        lane=mix(driveOut,lane,smooth(0,exitBay?48:27,u-begin))
      }
      if(i===route.length-1){
        const side=(destination.x-e.from.x)*e.dir
        if(destination.id===14)lane=mix(lane,side,smooth(59,4,end-u))
        if(destination.id===11)lane=mix(lane,side,smooth(24,2,end-u))
      }
      const p=arc(e,next,u,lane)
      const prev=points.at(-1)
      const len=prev?hypot(p.wx-prev.wx,p.wz-prev.wz):0
      if(prev&&len<.022)continue
      distance+=len
      let speed=e.kind==='join'?15:e.private?6.5:e.city?e.limit*.91:e.r.id===3?28:e.r.id===2?17.8:25.8
      if(!i&&(exitBay||exitPump)&&u<begin+52)speed=min(speed,exitBay?7:4.7)
      if(corner&&u>e.length-cut-2)speed=corner>0?4.9:5.28
      if(i===route.length-1&&(destination.id===14||destination.id===11)&&u>end-65)speed=destination.id===14?8:5.2
      points.push({...p,distance,speed,edge:e.id})
      if(!signalSeen&&e.to.signal&&u>=e.length-stopRadius-3.38) {
        signalSeen=true
        lights.push({distance:distance-(u-e.length+stopRadius+3.38),node:e.to,axis:e.h%2,dir:e.h,turn:corner})
      }
      if(!notice&&next&&u>=e.length-(corner?cut:1.8)){
        notice=true
        if(corner)events.push({distance,side:corner,text:corner<0?'左转':'右转',detail:crossName(next)})
        else if(next.kind==='join') {
          const entry=next.entry===(next.dir>0)
          const track=entry?next.child:next.r
          const side=next.entry?-1:1
          events.push({distance,side,text:entry?side===-1?'靠左分流':'靠右分流':side===-1?'向左汇入':'向右汇入',detail:track.code+'  '+track.title})
        }
        else if(e.kind==='join')events.push({distance,side:0,text:'继续直行',detail:next.r.title})
      }
      for(const v of via)if(v.index===i&&v.u<=u+.1&&!v.done){
        v.done=true
        visits.push({distance,place:v.place})
      }
    }
  }
  if(!points.length)return null
  if([11,14].includes(destination.id))events.push({distance:max(0,distance-(destination.id===14?56:25)),side:route.at(-1).dir>0?(destination.id===11?1:-1):(destination.id===11?-1:1),text:'驶入',detail:destination.name})
  events.push({distance,side:0,text:'目的地',detail:destination.name})
  // Back-propagate a comfort braking envelope through all turns and approaches.
  let next=0
  for(let i=points.length-1;i>=0;i--){
    const p=points[i],q=points[i+1]
    const len=q?q.distance-p.distance:0
    const curve=q?abs(angle(q.heading-p.heading))/max(.5,len):0
    p.speed=min(p.speed,Math.sqrt(4.46/max(.0001,curve)),Math.sqrt(next*next+5.45*len))
    next=p.speed
  }
  // Off-street destinations can involve a left turn across a live downhill
  // lane. Locate the swept conflict interval in actual station coordinates.
  const accesses=[]
  function driveway(e,entering){
    const side=e.r.id===2?-1:1
    if(e.dir===side)return // already on the same side as the turnout
    const overlap=points.filter(p=>p.edge===e.id&&(entering?distance-p.distance:p.distance)<84&&
      abs(p.x-(e.from.x-2.48*e.dir))<3.33)
    if(!overlap.length)return
    const a=overlap[0],b=overlap.at(-1)
    accesses.push({edge:e.opposite.id,dir:e.dir,stop:max(0,a.distance-6.17),end:b.distance+5,
      low:e.dir*a.s-7,high:e.dir*b.s+12,committed:false})
  }
  if(exitBay||exitPump)driveway(route[0],false)
  if([11,14].includes(destination.id))driveway(route.at(-1),true)
  return {points,route,events,lights,visits,destination,distance,stage,scenic,uTurn,accesses}
}
function crossName(e){
  if(e.kind==='road')return e.r.title
  if(e.private)return e.to.kind==='home'?'私人车库':e.to.kind==='parking'?'地下车场':'东岸码头'
  if(e.kind==='cross')return e.from.s===330?'松荫路':e.from.s===430?'港湾大道':'灯塔巷'
  return e.from.x===-76?'白桅商业街':'灯塔里'
}
function locate(points,p,index) {
  let best=1e8,k=index,f=0
  for(let i=max(0,index-12);i<min(points.length-1,index+35);i++){
    const a=points[i],b=points[i+1]
    const dx=b.wx-a.wx,dz=b.wz-a.wz
    const t=clamp(((p.wx-a.wx)*dx+(p.wz-a.wz)*dz)/(dx*dx+dz*dz))
    const distance=(p.wx-a.wx-t*dx)**2+(p.wz-a.wz-t*dz)**2
    if(distance<best){k=i;best=distance;f=t}
  }
  const a=points[k],b=points[k+1]||a
  return {index:k,off:Math.sqrt(best),distance:mix(a.distance,b.distance,f)}
}
export function journey(graph,traffic) {
  const net=graph.net
  let path=null, cursor=null,assist=false,reroute=0,arrived=null,waiting='',player
  let stages=0
  function dropIntent(d){if(d){d.navEdge=null;d.navTurn=0;d.navCross=null}}
  function set(d,destination,scenic=false,stage=0){
    const start=playerPose(net,d)
    const result=plan(graph,start,destination,scenic,stage)
    if(!result)return false
    dropIntent(d)
    path=result
    if(path.points.length===1)path.points.push({...path.points[0],wx:path.points[0].wx+.05,distance:.05})
    cursor=locate(path.points,start,0)
    reroute=0;stages=stage
    arrived=null
    waiting=''
    return true
  }
  function clear(d){dropIntent(d);path=cursor=null;assist=false;waiting='';arrived=null}
  function sample(m){
    const p=path.points,w=cursor.distance+max(0,m)
    let i=cursor.index
    while(p[i+1]&&p[i+1].distance<w)i++
    const a=p[i],b=p[i+1]||a
    const f=clamp((w-a.distance)/max(.0001,b.distance-a.distance))
    return {wx:mix(a.wx,b.wx,f),wz:mix(a.wz,b.wz,f),speed:mix(a.speed,b.speed,f),heading:a.heading+angle(b.heading-a.heading)*f}
  }
  function track(d,dt) {
    if(!path||arrived)return
    player=playerPose(net,d)
    cursor=locate(path.points,player,cursor.index)
    if(path.scenic){
      const n=path.visits.filter(v=>v.distance<cursor.distance+12).length
      stages=min(3,path.stage+n)
    }
    const dist=path.distance-cursor.distance
    if(dist<(assist?1.65:14)&&cursor.off<9&&(!assist||abs(d.speed)<.06)){
      dropIntent(d)
      arrived=path.destination
      assist=false
      waiting=''
      return '抵达　'+arrived.name
    }
    const behind=abs(angle(player.heading-path.points[cursor.index].heading))>2.1
    const lost=cursor.off>12||(path.uTurn?!behind:behind)||(cursor.off>8&&dist<45)
    reroute=lost?reroute+dt:0
    if(reroute>.69){
      dropIntent(d)
      assist=false
      const name=path.destination.name
      if(set(d,path.destination,path.scenic,stages))return '已重新规划　·　'+name
    }
  }
  function event(){
    if(!path||!cursor||arrived)return null
    if(path.uTurn)return {side:0,away:0,left:path.distance,text:'低速按 U 掉头',detail:''}
    const e=path.events.find(e=>e.distance>=cursor.distance-2.25)||path.events.at(-1)
    return {...e,away:max(0,e.distance-cursor.distance),left:path.distance-cursor.distance}
  }
  function toggle(d) {
    if(!path||arrived)return '先在地图上选择目的地'
    if(path.uTurn)return '先低速按 U 掉头，再开启领航'
    if(d.speed<-.05||d.gear<0)return '挂入前进挡后再开启领航'
    assist=!assist
    if(assist)d.manual=false
    else dropIntent(d)
    return assist?'领航中　·　踩踏板或转向即可接管':'已接管车辆'
  }
  return {
    set,clear,event,track,sample,toggle,
    get active(){return !!path&&!arrived},
    get path(){return path},get cursor(){return cursor},get arrived(){return arrived},
    get stage(){return stages},get assisted(){return assist},get waiting(){return waiting},
    release(d){dropIntent(d);assist=false;waiting=''},
    control(d,wet=0){
      if(!path||!assist)return null
      const p=playerPose(net,d)
      const remain=path.distance-cursor.distance
      if(remain<.76)return {throttle:0,brake:1,steer:0,handbrake:true,boost:false}
      const v=max(0,d.speed),v2=v*v
      const ahead=clamp(3.97+v*.42,4.15,18.6)
      let q=sample(ahead)
      let dx=q.wx-p.wx,dz=q.wz-p.wz
      const range=hypot(dx,dz)
      if(range<3){dx+=sin(q.heading)*(3-range);dz-=cos(q.heading)*(3-range)}
      const h=p.heading-angle(d.yaw-d.course)*smooth(5,12,v)
      const curv=2*(dx*cos(h)+dz*sin(h))/max(6,dx*dx+dz*dz)
      const local=net.sample(d.s)
      const free=net.current.id===4&&(p.x< -3.2||abs(d.yaw)>.13)
      const spec=d.spec
      const cap=lateralLimit(v2,spec)*(1-wet*spec.wet)
      const feed=free?0:smooth(4,16,v)*clamp(.41*local.curve*v2-2.75*v*sin(d.course),-cap*.68,cap*.68)
      const demand=curv*Math.sqrt(v2*v2+(cap/spec.corner)**2)+(free?0:9.81*local.bank)
      const raw=clamp((demand-feed)/(cap-.68*feed*Math.sign(demand-feed)),-1,1)
      const steer=Math.sign(raw)*(Math.sqrt(.72*.72+1.12*abs(raw))-.72)/.56
      d.navEdge=path.points[cursor.index].edge
      let target=sample(min(.36*remain,1.75+.1*v)).speed*(1-.082*wet)
      target=min(target,Math.sqrt(max(0,5.1*(remain-.42))))
      waiting=''
      const stop=path.lights.find(l=>l.distance-cursor.distance>=-.95)
      if(stop){
        const away=stop.distance-cursor.distance
        const state=lightsAt(stop.node,traffic.time,stop.axis)
        const clear=traffic.playerClear(stop.node,stop.dir,stop.turn)
        const rolling=v>2.3 && v2/8.6>away
        if((state!==1||!clear)&&away>-.85&&!(state===2&&rolling)){
          const speed=Math.sqrt(max(0,5.4*(away-.72*v-.22)))
          if(speed<target){target=speed;waiting=state===1?'路口让行':'等待信号'}
        }
      }
      if(traffic.active){
        const {fence,taperGap,taperLead}=traffic.driver
        if(fence<80){
          const limit=Math.sqrt(max(0,6.16*(fence-.74*v-1.06)))
          if(limit<target){target=limit;waiting='汇入让行'}
        }
        if(taperLead&&!taperLead.ignore){
          const limit=max(0,taperLead.v+.65*(taperGap-3-.94*v))
          if(limit<target){target=limit;waiting='并道跟车'}
        }
        const vehicles=traffic.visible
        const crossing=path.accesses.find(g=>g.stop-cursor.distance<49&&cursor.distance<g.end)
        d.navCross=null
        if(crossing){
          const {stop,dir,edge,low,high}=crossing,delta=stop-cursor.distance
          if(!crossing.committed){
            const opposing=vehicles.some(a=>{
              if(a.edge.id!==edge)return false
              const station=dir*a.p.s
              return station>low && station<high+9+.19*a.v*a.v+1.17*a.v
            })
            if(opposing&&delta> -2.6){
              const limit=Math.sqrt(max(0,5.24*(delta-.8*v-.74)))
              if(limit<target){target=limit;waiting='停车带让行'}
            }else if(delta<12)crossing.committed=true
          }
          if(crossing.committed)d.navCross=crossing
        }
        const f=sin(h),g=-cos(h)
        for(const a of vehicles) {
          if(abs(a.p.y-p.y)>4.3)continue
          const x=a.p.wx-p.wx,z=a.p.wz-p.wz
          const dist=x*f+z*g,side=abs(z*f-x*g)
          if(dist<.18||dist>72||side>8.5)continue
          const relative=cos(h-a.p.heading)
          const line=sample(dist)
          const sep=hypot(a.p.wx-line.wx,a.p.wz-line.wz)
          const gap=dist-a.half-2.3
          if(relative<.58 && (dist>18||sep>3.51))continue
          if(sep>2.18&&!(dist<10&&side<2.12))continue
          const safe=max(0,a.v*relative)
          const speed=min(Math.sqrt(max(0,safe*safe+5.41*(gap-3))),max(0,safe+.65*(gap-3.72-1.25*v)))
          if(speed<target){target=speed;waiting='保持车距'}
        }
      }
      const turn=event()
      d.navTurn=d.navCross?-1:turn?.side&&turn.away<max(33,2*v)?turn.side:0
      const err=target-v
      let effort=clamp(1.54*err,-11,4.22)+.5+spec.drag*v2+9.81*p.grade
      if(traffic.active&&traffic.driver.fence<62){
        const usable=max(.12,traffic.driver.fence-.16*v-.39)
        const decel=v2/(2*usable)
        if(decel>2.7)effort=min(effort,-decel-.64+9.81*p.grade)
      }
      const holding=target<.31&&v<.58
      return {
        steer,throttle:holding?0:clamp(effort/(d.model?motorForce(spec,d.gear,d.rpm):10.25)),brake:holding?.9:clamp(-effort/spec.brakes),
        handbrake:holding,boost:false
      }
    }
  }
}
