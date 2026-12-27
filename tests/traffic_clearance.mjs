import assert from 'node:assert/strict'
import { createNetwork } from '../src/network.js'
import { createRoute } from '../src/route.js'
import { lanes,localPose } from '../src/lanes.js'
import { makeTraffic } from '../src/traffic.js'
const net=createNetwork(createRoute()), g=lanes(net), traffic=makeTraffic(g)
const seconds=Number(process.argv[2]||560)
for(const density of [2,3]){
  let dummy=localPose(net.roads[4],410,-44)
  dummy.speed=0
  traffic.reset(density,true,dummy)
  const cars=traffic.cars
  const bad=new Map()
  let worst=100
  for(let i=0;i<seconds*30;i++){
    traffic.step(1/30,dummy,.14)
    if(i%5)continue
    for(const c of cars){
      for(const o of cars) {
        if(c.id<=o.id)continue
        const dx=c.p.wx-o.p.wx,dz=c.p.wz-o.p.wz
        if(Math.abs(dx)>6||Math.abs(dz)>6||Math.abs(c.p.y-o.p.y)>2)continue
        const a=c.p.heading,b=o.p.heading
        const along=Math.abs(dx*Math.sin(a)-dz*Math.cos(a))
        const y=Math.abs(dx*Math.cos(a)+dz*Math.sin(a))
        const u=Math.abs(dx*Math.sin(b)-dz*Math.cos(b))
        const v=Math.abs(dx*Math.cos(b)+dz*Math.sin(b))
        const co=Math.abs(Math.cos(a-b)),si=Math.abs(Math.sin(a-b))
        const clearance=Math.max(y-c.width-o.width*co-o.half*si,
          v-o.width-c.width*co-c.half*si,along-c.half-o.half*co-o.width*si,
          u-o.half-c.half*co-c.width*si)
        worst=Math.min(clearance,worst)
        if(clearance<-.04){
          const key=c.edge.id+'/'+o.edge.id
          if(!bad.has(key))bad.set(key,[i/30,c.id,o.id,c.p.road,o.p.road,c.v,o.v,c.u,o.u,clearance].map(n=>+n.toFixed(2)))
        }
      }
    }
  }
  console.log('SAT sweep',density,seconds,worst,bad.size,JSON.stringify([...bad].slice(0,16)))
  assert.equal(bad.size,0)
  assert(cars.filter(c=>c.v>1).length>cars.length*.25,'Gridlock')
}
