import assert from 'node:assert/strict'
import { createNetwork } from '../src/network.js'
import { createRoute } from '../src/route.js'
import { arc,at,cut,lightsAt,lanes,localPose,nextTurn } from '../src/lanes.js'
import { makeTraffic,stopRadius,playerPose } from '../src/traffic.js'
import { Drive } from '../src/drive.js'
const net=createNetwork(createRoute()), g=lanes(net), traffic=makeTraffic(g)
const distance=(p,q)=>Math.hypot(p.wx-q.wx,p.wz-q.wz,p.y-q.y)
const headings=(p,q)=>Math.acos(Math.cos(p.heading-q.heading))
let worst=[0,0]
for(const e of g.edges) {
  if(!e.private)assert(e.publicNext.length>0)
  for(const next of e.next){
    const extra=nextTurn(e,next)?cut:0
    const p=arc(e,next,e.length+extra)
    const q=at(next,extra)
    worst=[Math.max(worst[0],distance(p,q)),Math.max(worst[1],headings(p,q)*57.296)]
    if(distance(p,q)>.23)console.log('SEAM',e.id,next.id,distance(p,q).toFixed(2))
  }
}
console.log('directed connected lanes',g.edges.length,'max seam m / degrees',...worst)
assert(worst[0]<.025 && worst[1]<.5)
const d=new Drive()
net.place(d,4,430,0)
const dummy=localPose(net.roads[4],410,-44)
dummy.speed=0
let previous=0
for(const density of [0,1,2,3]){
  traffic.reset(density,true,dummy)
  const cars=traffic.cars
  console.log('density',density,'count',cars.length)
  assert(density?cars.length>previous:cars.length===0)
  previous=cars.length
  if(!density)continue
  const start=performance.now()
  let waits=0,illegal=0,nearest=1e3,minGap=1e3,violations=0
  const bad=new Map(),pos=new Map()
  const seconds=Number(process.argv[2]||125)
  for(let i=0;i<seconds*30;i++){
    traffic.step(1/30,dummy,i<200?0:.4)
    if(i%3)continue
    for(const c of cars) {
      assert(Number.isFinite(c.p.wx)&&Number.isFinite(c.p.y)&&c.v>=0)
      const e=c.edge,n=e.to
      const red=n.signal&&!lightsAt(n,traffic.time,e.h%2)
      const dist=e.length-c.u-stopRadius-c.half
      if(red&&dist<-.06&&!c.committed)illegal++
      if(red&&dist<2&&c.v<.2)waits++
      if(!c.near)continue
      for(const o of traffic.visible) {
        if(c.id<=o.id)continue
        const gap=distance(c.p,o.p)
        if(gap<nearest)nearest=gap
        if(gap>6)continue
        const a=c.p.heading,b=o.p.heading,dx=c.p.wx-o.p.wx,dz=c.p.wz-o.p.wz
        const along=Math.abs(dx*Math.sin(a)-dz*Math.cos(a))
        const y=Math.abs(dx*Math.cos(a)+dz*Math.sin(a))
        const u=Math.abs(dx*Math.sin(b)-dz*Math.cos(b))
        const v=Math.abs(dx*Math.cos(b)+dz*Math.sin(b))
        const co=Math.abs(Math.cos(a-b)),si=Math.abs(Math.sin(a-b))
        const clearance=Math.max(y-c.width-o.width*co-o.half*si,
          v-o.width-c.width*co-c.half*si,along-c.half-o.half*co-o.width*si,
          u-o.half-c.half*co-c.width*si)
        minGap=Math.min(minGap,clearance)
        if(clearance<-.04){
          violations++
          const key=c.edge.id+'/'+o.edge.id
          if(!bad.has(key))bad.set(key,[i/30,c.id,o.id,c.v,o.v,c.u,o.u,clearance].map(n=>+n.toFixed(2)))
        }
      }
    }
  }
  console.log('simulated',seconds,'in',((performance.now()-start)/1000).toFixed(2),'s',traffic.stats,
     'stopped samples',waits,'red violations',illegal,'city min clearance',minGap.toFixed(3),'overlaps',violations)
  if(bad.size)console.log([...bad].slice(0,7))
  assert(!violations,'NPC overlap in D4')
  assert(!illegal)
  if(seconds>50)assert(traffic.stats.turns&&traffic.stats.redStops&&traffic.stats.following)
  if(seconds>300)assert(cars.filter(c=>c.v>1).length>cars.length*.25,'Network gridlock')
}
traffic.reset(2,true,playerPose(net,d))
console.log('traffic test complete')
