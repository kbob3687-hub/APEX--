// Fixed-clock integration using the same Traveller, Drive, Navigator and
// signal logic as the game. Rendering and player input latency are absent.
import {Circulation} from '../src/circulation.js'
import {network} from './local.mjs'
import {Traveller,neutral,signalState} from '../src/drive.js'
import {itinerary} from '../src/navigation.js'
import {Electrics} from '../../src/electrics.js'
import {turn,rad} from '../src/region.js'
import fs from 'node:fs'
const map=network(),arg=process.argv.slice(2)
const tests=arg.includes('--all')?map.places.flatMap(a=>map.places.filter(b=>b!==a).map(b=>[a.id,b.id])):arg.filter(a=>!a.startsWith('--')).length?[arg.filter(a=>!a.startsWith('--'))]:[
 ['honcho','rail'],['rail','gate'],['honcho','panorama'],['mikuni','panorama'],['panorama','oishi'],['oishi','honcho'],['station','quay'],['mart','honcho'],['village','birch'],['nagaike','mikuni']]
const rows=[],dt=1/120,verbose=arg.includes('--log')
const file=arg.find(k=>k.startsWith('--out='))?.slice(6)
let count=0
for(const [a,b] of tests){
 const car=Number(arg.find(k=>k.startsWith('--car='))?.slice(6)??(count++%4))
 const wet=arg.includes('--rain')?.88:0
 const driver=new Traveller(map,new Electrics,car)
 const start=map.places.find(p=>p.id===a),finish=map.places.find(p=>p.id===b)
 const path=itinerary(map,start,finish,arg.includes('--fast'))
 driver.place(start,path.order[0].dir)
 driver.wet=wet;driver.seconds=25.4
 const traffic=Number(arg.find(k=>k.startsWith('--traffic='))?.slice(10)??0)
 if(traffic)driver.traffic=new Circulation(driver,traffic)
 let min=null,near=0,incidents=[]
 driver.goto(finish,path.byTime)
 const why=driver.engage()
 if(why)throw Error(why)
 const trace=driver.nav.trace,d=driver.drive
 let tick=0,wait=0,error=0,passed=0,red=0,wrong=0,open=0,peak=0,prev=0,stuck=0,crash=0
 const last=[],events=[]
 for(;tick<120*(path.length/3+180);tick++){
  const before=driver.hits
  driver.tick(dt,neutral)
  if(verbose||tick%12===0){
   const q=driver.q
   if(traffic)for(const c of driver.traffic.cars){
      const dx=c.p.x-d.x,dz=c.p.z+d.s
      if(dx*dx+dz*dz>61)continue
      const x=dx*Math.sin(d.yaw)-dz*Math.cos(d.yaw),y=dx*Math.cos(d.yaw)+dz*Math.sin(d.yaw)
      if(Math.abs(y)>1.79)continue
      min=Math.min(min??9e3,Math.abs(x))
      if(Math.abs(x)<c.length+d.spec.length-.36){
       near++
       if(incidents.length<3)incidents.push([Math.round(driver.seconds*10)/10,q.edge,Math.round(q.s),+d.speed.toFixed(2),Math.round(d.yaw/rad),c.id,c.p.road,Math.round(c.p.s),Math.round(c.p.heading/rad),+c.v.toFixed(2),+x.toFixed(2),+y.toFixed(2),c.reason,trace.pending])
      }
    }
   if(verbose&&tick%12===0){
     const f=[Math.floor(tick*dt*10)/10,Math.round(trace.at||0),q.edge,Math.round(q.s),q.side.toFixed(2),d.speed.toFixed(1),trace.error.toFixed(2),Math.round(trace.to/rad),Math.round(d.yaw/rad),trace.wanted.toFixed(1),d.steer.toFixed(2),driver.pad.throttle.toFixed(2),driver.pad.brake.toFixed(2),trace.pending].join(' ')
     if(last.length>17)last.shift()
     last.push(f)
     if(verbose&&arg.includes('--stream'))console.log(f)
   }
   error=Math.max(error,trace.error);peak=Math.max(peak,d.speed*3.6)
   const dir=Math.cos(q.road.sample(q.s).heading-d.yaw)>0?1:-1
   if(q.s>17&&q.s<q.road.length-17&&d.speed>2){
     if(dir*q.side>.12)wrong+=Math.abs(d.speed)*dt*(verbose?1:12)
     open+=Math.abs(d.speed)*dt*(verbose?1:12)
   }
  }
  if(trace.waiting)wait+=dt
  for(const s of trace.stops)if(prev<=s.s+.8&&trace.at>s.s+.8){
   passed++;if(signalState(s.node,s.phase,driver.seconds)===0){
      red++
      if(arg.includes('--diag'))console.log('red',s.node.i,s.phase,driver.seconds,s.clear,s.waited,trace.at-s.s,d.speed)
    }
  }
  if(trace.at-prev<.00025)stuck+=dt;else stuck=0
  prev=trace.at
  if(driver.hits>before){
    if(verbose)console.log('impact',last.join('\n'))
    events.push([driver.q.edge,Math.round(driver.q.s),+driver.q.side.toFixed(2),+trace.error.toFixed(2)])
    crash++
  }
  if(!driver.guided||stuck>58||(arg.includes('--break')&&crash))break
 }
 const ok=!near&&trace.remaining<=2.2&&driver.placed===2&&!crash&&red===0&&driver.hold
 const row={a,b,car,wet,path:Math.round(path.length),s:Math.round(trace.at),odo:Math.round(driver.odo),
 seconds:+(tick*dt).toFixed(1),wait:+wait.toFixed(1),peak:+peak.toFixed(1),stops:passed,red,hits:driver.hits,
 maxErr:+error.toFixed(2),wrong:+wrong.toFixed(1),open:+open.toFixed(1),ok}
 if(traffic&&!ok&&arg.includes('--diag')){
   const sim=driver.traffic
   console.log('player',driver.q.edge,driver.q.s,driver.drive.speed,sim.lead,sim.playerNode?.i,sim.time)
   for(const [n,v] of sim.owners)console.log('reserved',n.i,v.id??'you')
   console.table(sim.cars.filter(c=>Math.hypot(c.p.x-d.x,c.p.z+d.s)<105).map(c=>[c.id,c.lane.r.i,c.lane.dir,c.lane.node.i,c.arc?.b.r.i,Math.round(c.s),Math.round(c.dist),c.v.toFixed(1),c.queued.toFixed(1),c.reason,signalState(c.lane.node,c.lane.arm.phase,sim.time)]))
 }
 if(traffic)Object.assign(row,{traffic,min:min===null?null:+min.toFixed(2),near,incidents,eventsAI:driver.traffic.stats})
 if(!ok)Object.assign(row,{events,why:driver.message||'timeout',pending:trace.pending,edge:driver.q.edge,station:driver.q.s})
 rows.push(row)
 console.log(JSON.stringify(row))
 if(verbose&&!ok)console.log(last.join('\n'))
 if(file)fs.writeFileSync(file,JSON.stringify(rows,null,2))
}
if(rows.some(v=>!v.ok))process.exitCode=1
