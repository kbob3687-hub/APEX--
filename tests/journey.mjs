import {createNetwork} from '../src/network.js'
import {createRoute} from '../src/route.js'
import {lanes} from '../src/lanes.js'
import {playerPose,makeTraffic} from '../src/traffic.js'
import {plan,journey,places,home,transfer} from '../src/journey.js'
import {adaptRoad,resolveStreet,roadFilm} from '../src/access.js'
import {Drive} from '../src/drive.js'
import {Electrics} from '../src/electrics.js'
import assert from 'node:assert/strict'
const net=createNetwork(createRoute()),g=lanes(net),tr=makeTraffic(g),sys=new Electrics()
const d=new Drive()
const run=journey(g,tr)
const [, ,density='2',hz='30',dest='14',from='8',wet='0',show,car='0',departure='0']=process.argv
let failed=false
function trip(origin,goal,scenic){
  d.model=Number(car)
  transfer(net,d,origin)
  tr.reset(+density,true,playerPose(net,d));sys.reset()
  run.clear(d)
  for(let j=0;j<Number(departure)*30;j++)tr.step(1/30,playerPose(net,d),+wet)
  assert(run.set(d,goal,scenic))
  const e=run.path
  run.toggle(d)
  console.log(origin.name,'to',goal.name,'route',e.distance.toFixed(0),e.route.map(a=>a.id).join(' '),e.events.map(a=>a.text+a.detail).join(' '))
  const rate=120/+hz
  let red=0, idx=0
  let hits=0,prev=0,off=0,wait=0,travel=0,stopped=0,old=false,events=[],takeovers=0
  const at=()=>[net.current.id,net.dir,net.native(d.s),d.x*net.dir,d.yaw*57.3,d.speed*3.6,run.cursor.off,run.cursor.distance].map(n=>+n.toFixed(2))
  for(let tick=0;tick<120*1400;tick+=rate){
    const result=run.track(d,rate/120)
    if(result)console.log('event',result,at())
    if(!run.assisted){
      if(!run.arrived){takeovers++;failed=true}
      break
    }
    const input=run.control(d,+wet)
    if(show==='merge'&&tick%24===0&&Number(process.env.TRACE||0)<=tick/120&&tr.driver.edge){
      const a=tr.driver
      console.log(tick/120,'edge',a.edge.id,Math.round(a.u*10)/10,'fence',a.fence.toFixed(2),d.navEdge,+d.speed.toFixed(2),+input.brake.toFixed(2),run.waiting,net.native(d.s).toFixed(2),tr.near.filter(c=>Math.abs(c.p.s-net.native(d.s))<110).map(c=>[c.id,c.edge.id,+c.u.toFixed(1),+c.v.toFixed(1),+c.fence.toFixed(2)].join('/')).join(' '))
    }
    if(show==='show'&&tick%120===0)console.log(tick/120,JSON.stringify(at()),input.steer.toFixed(2),input.throttle.toFixed(2),input.brake.toFixed(2),run.waiting)
    while(run.path.lights[idx]?.distance+1.16<run.cursor.distance){
      const stop=run.path.lights[idx++]
      const t=(tr.time+stop.node.offset+stop.axis*12)%24
      if(t>11.15) {red++;console.log("red",stop.node.id,t,JSON.stringify(at()))}
    }
    if(run.waiting&&d.speed<.31)wait+=rate/120
    off=Math.max(off,run.cursor.off)
    if(Math.abs(d.speed)<.07)stopped+=rate/120
    else stopped=0
    if(stopped>36){
      console.log('stuck',JSON.stringify(at()),input,run.waiting,run.event(),tr.near.map(c=>[c.id,c.v,c.p.s,c.p.x,c.edge.id,c.u,c.next.id,c.committed]))
      failed=true;break
    }
    for(let i=0;i<rate;i++){
      const before=d.s
      tr.step(1/120,playerPose(net,d),+wet)
      const r=adaptRoad(net,d,net.sample(d.s))
      r.wet=roadFilm(net,d,+wet)
      const pad=sys.step(1/120,d,input)
      d.step(1/120,pad,r)
      sys.after(d)
      tr.contact(d,net)
      resolveStreet(net,d)
      const transition=net.transition(d,before)
      if(transition){events.push(transition);console.log('road',tick/120,transition,at())}
      if(d.hit>prev+.05){
        hits++
        if(hits<3)console.log('hit',tick/120,JSON.stringify(at()),tr.stats.contacts,run.waiting,
          JSON.stringify(tr.near.filter(a=>Math.hypot(a.p.wx-playerPose(net,d).wx,a.p.wz-playerPose(net,d).wz)<8).map(a=>[a.id,a.edge.id,a.next.id,a.committed,a.p.s,a.p.x,a.v])))
        if(hits>=12) {failed=true;return}
      }
      travel+=d.speed/120
      prev=d.hit
    }
  }
  console.log('end',JSON.stringify(at()),'hits',hits,'off',off.toFixed(2),'tr',tr.stats.contacts,'wait',wait.toFixed(1),'red',red,'travel',travel.toFixed(),tr.time.toFixed(2),!!run.arrived)
  failed ||= !run.arrived||hits>0||red>0
}
trip(places[+from],places[+dest],dest==='14'&&from==='8')
if(failed)process.exitCode=1
