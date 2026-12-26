import * as T from 'three'
import { noise } from './route.js'
import { bakedSurface } from './baked.js'
import base from '../assets/cycles/rail_base.png'
import channels from '../assets/cycles/rail_nra.png'
import profile from '../assets/cycles/rail.json'

export function zinc() {
  return bakedSurface('rail',base,channels,{metal:.62,rough:1.03,strength:.94,ao:.78,baseMean:.29,
    roughMean:.505,vertexColors:true,aniso:8,repeat:true})
}
// The body of the sheet shares vertices around the rolled section. V follows
// the high object's developed length and U stops precisely at the next joint.
export function barrier(r, steel, lamps, s, t, x, z, marker = false, full = false) {
  const k = Math.sign(x)
  const col = new T.Color(0xdadbd7).multiplyScalar(
    0.93 + 0.088 * noise(s * 0.14, x) + 0.096 * noise(s * 0.02, x),
  )
  const p = (u, y, d = 0) => r.flat(u, (u === s ? x : z) - k * d, y)
  steel.bar(p(s,-.27),p(s,.797),.112,.135,0xa3a59e)
  if(full)steel.bar(p(s,.58,.062),p(s,.59,.147),.089,.248,0x858685)
  for (let j = 0; j < profile.length; j++) {
    const [h,a,v]=profile[j]
    const i=steel.p.length/3
    steel.add(p(s,h,a),0,v,col)
    steel.add(p(t,h,a),1,v,col)
    if(j)steel.strip(i-2,2,k>0)
  }
  if (marker) {
    let q = (h) => p(s, h, 0.115)
    steel.bar(q(0.744), q(0.92), 0.12, 0.063, 0x454646)
    lamps.bar(q(0.821), q(0.893), 0.091, 0.073, k < 0 ? 0xd98c36 : 0xc2bda2)
  }
}

