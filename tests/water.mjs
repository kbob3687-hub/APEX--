import assert from 'node:assert/strict'
import {createRoute} from '../src/route.js'
import {createNetwork} from '../src/network.js'
import {vessels,atSea} from '../src/islets.js'
const base=createRoute(),net=createNetwork(base)
const road=net.roads.flatMap(r=>Array.from({length:Math.floor(r.length/10)},(_,i)=>r.flat(i*10)))
let count=0
for(const [x,z,a,b,sail] of vessels){
  let danger=0,m=1e9,at=null
  for(let i=0;i<2048;i++){
    const t=2*Math.PI*i/2048
    const X=x+Math.sin(t)*a,Z=z+Math.cos(t)*b
    if(!atSea(X,Z,sail?12:26)){if(!at)at=[Math.round(X),Math.round(Z)];danger++}
    for(const q of road)m=Math.min(m,(X-q.x)**2+(Z-q.z)**2)
  }
  count+=danger
  const space=Math.round(Math.sqrt(m))
  console.log(x,z,'island warnings',danger,at,'nearest road centre',space)
  if(space<85)count++
}
assert.equal(count,0)
