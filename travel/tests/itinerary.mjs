import {network} from './local.mjs'
import {itinerary,Navigator,guidePath} from '../src/navigation.js'
import {turn} from '../src/region.js'
import assert from 'node:assert/strict'
const net=network(),rows=[]
const m=net.nodes.length
const cost=Array.from({length:m},(_,i)=>Array.from({length:m},(_,j)=>i===j?0:Infinity))
for(const r of net.roads)cost[r.a][r.b]=cost[r.b][r.a]=Math.min(cost[r.a][r.b],r.length)
for(let k=0;k<m;k++)for(let i=0;i<m;i++)for(let j=0;j<m;j++)cost[i][j]=Math.min(cost[i][j],cost[i][k]+cost[k][j])
let comparison=0
for(const a of net.places)for(const b of net.places)if(a!==b){
  const A=net.edges[a.edge],B=net.edges[b.edge]
  let best=A===B?Math.abs(a.s-b.s):Infinity
  for(const i of [A.a,A.b])for(const j of [B.a,B.b])best=Math.min(best,Math.abs(A.atNode(i)-a.s)+cost[i][j]+Math.abs(B.atNode(j)-b.s))
  const route=itinerary(net,a,b),fast=itinerary(net,a,b,true),t=guidePath(net,route)
  assert.ok(Math.abs(route.length-best)<1e-5)
  assert.ok(route.length<=fast.length+1e-4)
  assert.ok(fast.seconds+3*fast.order.length<=route.seconds+3*route.order.length+.01)
  for(let i=1;i<route.order.length;i++)assert.equal(route.order[i].entry,route.order[i-1].exit)
  for(const r of [route,fast]){
    assert.ok(r.order[0].road.i===a.edge&&r.order.at(-1).road.i===b.edge)
    assert.ok(r.order.every(u=>u.len>0&&!isNaN(u.len)))
  }
  if(fast.length>route.length+3)comparison++
  rows.push({from:a.id,to:b.id,metres:Math.round(route.length),fast:Math.round(fast.length),route:route.order.map(u=>u.road.i),turns:route.order.slice(0,-1).map(u=>u.turn),signals:t.stops.length})
}
assert.equal(rows.length,210)
console.log(rows.length,'itineraries with independent shortest-path check.',comparison,'alternative quick routes. Longest',Math.max(...rows.map(q=>q.metres)))
for(const row of rows)if(row.from==='honcho'&&['panorama','oishi','rail'].includes(row.to))console.log(row.to,row.metres,row.route.join(' → '),row.signals)
const nav=new Navigator(net)
nav.start(net.places[0],net.places[1])
const p=net.edges[19].sample(1000)
nav.update(net.find(p.x,p.z),p.x,p.z,p.heading,10,1.5)
assert.ok(nav.replans===1&&nav.path.order[0].road.i===19)
if(process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2],JSON.stringify(rows,null,1))
