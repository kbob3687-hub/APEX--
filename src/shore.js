import * as T from 'three'
import {random} from './route.js'

// Build a compact 2D distance mask where the actual triangles meet the water.
// Geometry and foam stay registered across procedural changes, no depth readback.
export function shallows(scene,m,quality) {
  const n=[768,1024,1536,2048][quality]
  const buf=new Uint8Array(n*n),px=n/3072,reach=21*px
  const points=[],rng=random(66195),cells=new Set()
  function stamp(X,Z){
    const cx=(X+443)*px-.5,cz=(Z+1856)*px-.5
    if(cx<0||cx>=n||cz<0||cz>=n)return
    const key=(Math.floor(X/28)+35)*4096+Math.floor(Z/28)
    if(!cells.has(key)&&rng()<.059&&X> -137&&Z> -1491){
      cells.add(key)
      if((Z>330&&X<1105)||X<248||X>1300)points.push([X,Z])
    }
    const x0=Math.max(0,Math.ceil(cx-reach)),x1=Math.min(n-1,Math.floor(cx+reach))
    const z0=Math.max(0,Math.ceil(cz-reach)),z1=Math.min(n-1,Math.floor(cz+reach))
    for(let z=z0;z<=z1;z++){
      const dz=(z-cz)**2
      for(let x=x0;x<=x1;x++){
        const t=255*(1-Math.sqrt(dz+(x-cx)**2)/reach)
        const k=x+n*z
        if(t>buf[k])buf[k]=t
      }
    }
  }
  const v0=new T.Vector3(),v1=new T.Vector3()
  scene.traverse(o=>{
    if(!o.isMesh||!(o.material===m.land||o.material===m.rock||o.name==='Offshore island'))return
    const g=o.geometry,I=g.index?.array,P=g.attributes.position.array
    if(!I)return
    function cross(a,b,out) {
      const k=P[a+1]/(P[a+1]-P[b+1])
      out.x=P[a]+(P[b]-P[a])*k
      out.z=P[a+2]+(P[b+2]-P[a+2])*k
    }
    for(let i=0;i<I.length;i+=3){
      const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3
      const u=P[a+1]>0,v=P[b+1]>0,w=P[c+1]>0
      if(u===v&&v===w)continue
      if(u!==v){cross(a,b,v0);cross(c,u===w?b:a,v1)}
      else {cross(a,c,v0);cross(b,c,v1)}
      const len=Math.max(1,Math.ceil(Math.hypot(v1.x-v0.x,v1.z-v0.z)*.3))
      for(let k=0;k<len;k++)stamp(v0.x+(v1.x-v0.x)*(k/len),v0.z+(v1.z-v0.z)*(k/len))
    }
  })
  const field=new T.DataTexture(buf,n,n,T.RedFormat,T.UnsignedByteType)
  field.magFilter=field.minFilter=T.LinearFilter
  field.needsUpdate=true
  return {field,points}
}
