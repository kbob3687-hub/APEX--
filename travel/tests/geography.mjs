import {network,terrain} from './local.mjs'
import {lotDistance,point,turn,rad} from '../src/region.js'
import {fuji} from '../src/places.js'
import assert from 'node:assert/strict'
const map=network(),m=terrain(),sample=[]
assert.equal(map.roads.length,38)
assert.equal(map.nodes.length,25)
assert.ok(map.total>79500)
let high=0,at,peak
for(let i=0;i<m.h.length;i++)if(m.h[i]>high){high=m.h[i];at=i}
peak={x:(at%2049-1024)*24,z:(Math.floor(at/2049)-1024)*24}
assert.ok(Math.hypot(peak.x-fuji.x,peak.z-fuji.z)<100&&high/4>3750)
console.log('Network',map.total,'metres,',map.nodes.filter(n=>n.signal).length,'signal crossings, grid maximum',high/4,peak)
for(const p of map.places){
 const d=Math.hypot(fuji.x-p.x,fuji.z-p.z)
 const h=(Math.atan2(fuji.x-p.x,p.z-fuji.z)/rad+360)%360,e=Math.atan2(high/4-p.y,d)/rad
 let k=90,gap=1e9
 for(let t=.008;t<.9;t+=.002){
   const q=m.height(p.x+(fuji.x-p.x)*t,p.z+(fuji.z-p.z)*t)
   k=Math.min(k,(e-Math.atan2(q-p.y-2,t*d)/rad))
   gap=Math.min(gap,(high/4-p.y)*t+p.y+2-q)
 }
 const dock=map.surface(p.x,p.z)
 const pos=map.locate(p.x,p.z)
 const stat={name:p.name,lat:+pos.lat.toFixed(6),lon:+pos.lon.toFixed(6),alt:+p.y.toFixed(1),distance:+d.toFixed(1),bearing:+h.toFixed(2),altitude:+e.toFixed(2),margin:+gap.toFixed(1)}
 sample.push(stat)
 console.log(p.name,stat.bearing,stat.altitude,stat.margin,Math.round(dock.gap))
 assert.ok(dock.gap<-.78)
}
for(const r of map.roads){
 for(const p of r.path){
   assert.ok(p.y>694&&p.y<1192&&Number.isFinite(p.bank))
   if(Math.abs(p.grade)>.147)console.log('Grade',r.i,Math.round(p.s),p.grade.toFixed(3))
   const q=map.find(p.x,p.z,r.i)
   assert.ok(q.d2<.0001&&q.edge===r.i)
 }
}
for(const l of map.lots){
 const diff=[-l.span,l.span].map(ds=>{
   const a=map.edges[l.edge].sample(l.s+ds)
   const q=point(l.p,ds)
   return Math.hypot(a.x-q.x,a.z-q.z)
 })
 if(Math.max(...diff)>2)console.log('Pad offset',l.id,diff.map(n=>n.toFixed(2)))
}
if(process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2],JSON.stringify(sample,null,2))
