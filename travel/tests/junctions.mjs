import {network} from './local.mjs'
import {guidePath} from '../src/navigation.js'
import {turn,rad} from '../src/region.js'
const map=network(),bads=[],info=process.argv.includes('--detail')
let turns=0,max=0
for(const n of map.nodes){
 if(info)console.log(n.i,n.links.map(l=>l.r.i+(l.dir===1?'+':'-')+':'+(l.heading/rad).toFixed(0)+'° / '+l.cut.toFixed(1)+'m').join(' '))
 for(const a of n.links)for(const b of n.links)if(a!==b){
  const u=a.r.atNode(n.i),v=b.r.atNode(n.i)
  const order=[
    {road:a.r,dir:-a.dir,len:34,start:u+a.dir*34,end:u,exit:n.i,angle:turn(b.heading-a.heading-Math.PI)},
    {road:b.r,dir:b.dir,len:34,start:v,end:v+b.dir*34}
  ]
  turns++
  let gap=-1e9,pinch,minRad=1e6
  const trace=guidePath(map,{order})
  for(const p of trace.points){
   for(const shift of [-1.51,0,1.51]){
    const x=p.x+Math.sin(p.h)*shift,z=p.z-Math.cos(p.h)*shift
    const hit=map.surface(x,z).gap+1.04
    if(hit>gap){gap=hit;pinch=p.s}
   }
   if(p.k)minRad=Math.min(minRad,1/Math.abs(p.k))
  }
  max=Math.max(max,gap)
  if(gap>-.205||minRad<4.62)bads.push([n.i,a.r.i,b.r.i,Math.round(order[0].angle/rad),+minRad.toFixed(2),+gap.toFixed(2),Math.round(pinch)])
 }
}
console.table(bads)
console.log({turns,max})
if(max>.01)process.exitCode=1
