import assert from 'node:assert/strict'
import {createRoute} from '../src/route.js'
import {createNetwork} from '../src/network.js'
import {lanes} from '../src/lanes.js'
import {Drive} from '../src/drive.js'
import {roofs,cover,pumps} from '../src/portico.js'
import {shelter,roadFilm} from '../src/access.js'

const net=createNetwork(createRoute())
lanes(net)
const r=net.roads[4]
const d=new Drive()
const field=roofs(r)
assert.equal(field.areas.length,6)
let samples=0
for(const dir of [-1,1]){
  for(const [s,x,wet] of [[430,-205,0],[428.27,-206,0],[430,-190,1],[332,-210,0],[330,-185,1],
             [484,-56,1],[464,-61,1],[507,-53,1],[472,-74,1],[496,-52,0],[472,-61,0]]){
    net.place(d,4,s,x*dir,dir)
    assert.equal(shelter(net,d),1-wet,String([dir,s,x]))
    assert.ok(Math.abs(roadFilm(net,d,1)-(wet||.03))<1e-5)
    assert.equal(roadFilm(net,d,0),0)
  }
  for(let i=0;i<=760;i++){
    const s=316+i*.25
    for(let x=-217;x<=-41;x+=.5){
      d.s=s*dir; d.x=x*dir
      const a=shelter(net,d),b=cover(r,s,x)
      assert.ok(Math.abs(a-b)<1e-6,String([dir,s,x,a,b]))
      samples++
    }
  }
}
for(const p of pumps){
  const origin=r.flat(p,-56)
  const a=field.areas.find(v=>v.type===2&&Math.abs(v.x-origin.x)<.01)
  assert.ok(a)
  assert.ok(Math.abs(field.distance(origin.x,origin.z)+5.4)<1e-6)
  for(const edge of [-1,1]) {
    assert.ok(Math.abs(field.distance(origin.x+edge*9.55*a.c,origin.z+edge*9.55*a.s))<1e-6)
    assert.ok(Math.abs(field.distance(origin.x+edge*5.4*a.s,origin.z-edge*5.4*a.c))<1e-6)
  }
}
console.log({samples,pumps})
