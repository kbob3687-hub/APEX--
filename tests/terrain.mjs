// Query the actual rendered triangles, including interpolation at a road
// edge. A coarse mesh can protrude through a road even with safe vertices.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createRoute} from '../src/route.js'
import {createNetwork} from '../src/network.js'
import {vessels} from '../src/islets.js'
import {massGrid,islandGrid,fieldAt} from '../src/topography.js'
const data=f=>fs.readFileSync(new URL('../assets/cliffs/'+f,import.meta.url))
const atlas=JSON.parse(data('ranges.json')),buffer=data('ranges.bin')
const net=createNetwork(createRoute())
function sampler(q,k) {
  const a=atlas[k],tile=fieldAt(k,atlas,buffer)
  const verts=[]
  function add(x,y,z){verts.push({x,y,z})}
  const {nx,nz,index}=k?islandGrid(tile,k-1,q,add):massGrid(tile,q,add)
  const point=(X,Z,a,b,c)=>{
    const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
    const u=((b.z-c.z)*(X-c.x)+(c.x-b.x)*(Z-c.z))/det
    const v=((c.z-a.z)*(X-c.x)+(a.x-c.x)*(Z-c.z))/det
    if(u<-.00001||v<-.00001||u+v>1.00001)return -Infinity
    return u*a.y+v*b.y+(1-u-v)*c.y
  }
  if(index){
    const bins=Array.from({length:Math.ceil(nx/8)*Math.ceil(nz/8)},()=>[])
    const X=x=>Math.min(nx/8-1,Math.max(0,Math.floor(nx*(x-a.x)/a.sx/8)))
    const Z=z=>Math.min(nz/8-1,Math.max(0,Math.floor(nz*(z-a.z)/a.sz/8)))
    const edge=new Map()
    for(let i=0;i<index.length;i+=3){
      const [u,v,w]=index.slice(i,i+3)
      const A=verts[u],B=verts[v],C=verts[w]
      assert((B.z-A.z)*(C.x-A.x)>(B.x-A.x)*(C.z-A.z),'downward face')
      for(const [a,b] of [[u,v],[v,w],[w,u]]){
        const key=Math.min(a,b)*verts.length+Math.max(a,b)
        if(edge.has(key))edge.delete(key)
        else edge.set(key,[a,b])
      }
      bins[Z((A.z+B.z+C.z)/3)*nx/8+X((A.x+B.x+C.x)/3)].push([A,B,C])
    }
    for(const [u,v] of edge.values()){
      const A=verts[u],B=verts[v]
      assert([a.x,a.x+a.sx].some(x=>A.x===x&&B.x===x)||
             [a.z,a.z+a.sz].some(z=>A.z===z&&B.z===z),'T junction in adaptive sheet')
    }
    return (x,z)=>{
      if(x<a.x||z<a.z||x>a.x+a.sx||z>a.z+a.sz)return -Infinity
      for(const [A,B,C] of bins[X(x)+Z(z)*nx/8]){
        const h=point(x,z,A,B,C)
        if(isFinite(h))return h
      }
      throw new Error('gap in adaptive surface')
    }
  }
  return (x,z)=>{
    if(x<a.x||z<a.z||x>a.x+a.sx||z>a.z+a.sz)return -Infinity
    const col=Math.floor(nx*(x-a.x)/a.sx)
    const row=Math.floor(nz*(z-a.z)/a.sz)
    for(let j=Math.max(row-1,0);j<=Math.min(row+1,nz-1);j++){
      for(let i=Math.max(col-1,0);i<=Math.min(col+1,nx-1);i++){
        const n=j*(nx+1)+i
        const a=verts[n],b=verts[n+nx+1],c=verts[n+1],d=verts[n+nx+2]
        const y=Math.max(point(x,z,a,b,c),point(x,z,b,c,d))
        if(isFinite(y))return y
      }
    }
    return -Infinity
  }
}
let fail=0
for(let q=0;q<4;q++){
  const fields=atlas.map((_,i)=>sampler(q,i))
  let min=Infinity,worst=null,total=0,sea=Infinity,track=null,trespass=0
  for(let road of net.roads)for(let s=0;s<road.length;s+=2)for(let x of [-5.9,-2.9,0,2.9,5.9]){
    const p=road.flat(s,x)
    for(let i=0;i<fields.length;i++){
      const dy=p.y-fields[i](p.x,p.z)
      if(dy<min){min=dy;worst=[road.id,s,x,i]}
      if(dy<.1)trespass++
    }
    total++
  }
  for(let j=0;j<vessels.length;j++){
    const [x,z,a,b,sail]=vessels[j],size=sail?7:11
    for(let k=0;k<2048;k++){
      const t=2*Math.PI*k/2048
      const X=x+Math.sin(t)*a,Z=z+Math.cos(t)*b
      for(let [u,v] of [[0,0],[-size,0],[size,0],[0,-size],[0,size]]){
        for(let i=0;i<fields.length;i++){
          const water=-fields[i](X+u,Z+v)
          if(water<sea){sea=water;track=[j,k,i]}
        }
      }
    }
  }
  console.log('Q'+q,'road probes',total,'min gap',min.toFixed(2),worst,'collisions',trespass,'water',sea.toFixed(2),track)
  if(trespass||sea<.1)fail++
}
assert.equal(fail,0)
