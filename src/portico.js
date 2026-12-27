import {gridPoint,gateS} from './streets.js'
import {smooth} from './route.js'

// Metres across and along the street tangent. A covered fuel island is
// 19 x 10.72 m. Leave the central passage and the two driveways in the rain.
// The curved parking roof is split into three short chords.
const cache=new WeakMap()
export const pumps=[472,496]
function make(r){
  const areas=[]
  function rectangle(s,x,w,l,type){
    const center=gridPoint(r,s,x)
    const angle=r.sample(s).heading
    areas.push({x:center.x,z:center.z,c:Math.cos(angle),s:Math.sin(angle),w,l,type})
  }
  rectangle(gateS,-206,11.31,10.96,0)
  for(const [a,b] of [[320,331],[331,342],[342,354]]){
    const u=gridPoint(r,a,-210.5),v=gridPoint(r,b,-210.5)
    rectangle(.5*(a+b),-210.5,10.58,.5*Math.hypot(u.x-v.x,u.z-v.z)+.25,1)
  }
  for(const s of pumps)rectangle(s,-56,9.55,5.4,2)
  function distance(x,z){
    let d=1e4
    for(const a of areas){
      const u=x-a.x,v=z-a.z
      d=Math.min(d,Math.max(Math.abs(u*a.c+v*a.s)-a.w,Math.abs(u*a.s-v*a.c)-a.l))
    }
    return d
  }
  // Compile world origin and basis once. Three channels hold signed
  // distances to the workshop, parking deck and two shelters respectively.
  const shader=`
    float shelterBox(vec2 p,vec2 u,vec2 size){
      vec2 q=abs(vec2(dot(p,u),dot(p,u.yx*vec2(1.,-1.))))-size;
      return max(q.x,q.y);
    }
    vec3 roofRanges(vec2 p){
      vec3 d=vec3(500.);
      if(p.x>458.&&p.x<790.&&p.y< -1577.&&p.y> -1800.){
        ${areas.map(({x,z,s,c,w,l,type})=>{
          const k='xyz'[type]
          return `d.${k}=min(d.${k},shelterBox(p-vec2(${x.toFixed(5)},${z.toFixed(5)}),vec2(${c.toFixed(8)},${s.toFixed(8)}),vec2(${w.toFixed(5)},${l.toFixed(5)})));`
        }).join('\n')}
      }
      return d;
    }
    float roofDistance(vec3 d){return min(d.x,min(d.y,d.z));}
  `
  const value={distance,areas,shader}
  cache.set(r,value)
  return value
}
export function roofs(r){return cache.get(r)||make(r)}
export function cover(r,s,x){
  const p=r.flat(s,x)
  const dist=roofs(r).distance(p.x,p.z)
  return smooth(1.12,-1.44,dist)
}
