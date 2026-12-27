import {random} from './route.js'
import {islands} from './islets.js'
// The geometry, distant tree bases and shading all use the same coordinate
// system, including where two different islands overlap in plan view.
export function fieldAt(index,blocks,heights) {
  const b=blocks[index]
  const {width:w,height:h,sx,sz,uv}=b
  const r=new Int16Array(heights.buffer,heights.byteOffset+b.offset,w*h)
  const g=new Uint8Array(heights.buffer,heights.byteOffset+b.offset+w*h*2,w*h)
  const mx=(w-1)/sx,mz=(h-1)/sz
  function tap(data,x,z) {
    const gx=Math.max(0,Math.min(w-1,(x-b.x)*mx))
    const gz=Math.max(0,Math.min(h-1,(z-b.z)*mz))
    const i=Math.min(w-2,gx|0),j=Math.min(h-2,gz|0)
    const p=i+j*w,u=gx-i,v=gz-j
    return (1-v)*((1-u)*data[p]+u*data[p+1])+v*((1-u)*data[p+w]+u*data[p+w+1])
  }
  return {
    bounds:b,field:r,
    elevation:(x,z)=>tap(r,x,z)/64,
    habitat:(x,z)=>tap(g,x,z)/255,
    u:x=>uv[0]+uv[2]*(x-b.x)/sx,
    v:z=>uv[1]+uv[3]*(z-b.z)/sz
  }
}

export function massGrid(tile,quality,visit){
  const nx=[145,194,226,288][quality],nz=[159,227,264,354][quality]
  const rnd=random(504)
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=-120+1670*i/nx+3.6*rnd(),z=-1390+2130*j/nz+3.6*rnd()
    visit(x,tile.elevation(x,z),z)
  }
  return {nx,nz}
}
// An eight-cell diamond reaches the original survey spacing in six splits.
// Each edge midpoint has one decision shared by BOTH of its triangles.
// Visiting whole levels from fine to coarse propagates that decision all
// the way to the root pair, even when a ridge crosses a block boundary.
function hierarchy(stride){
  const levels=Array.from({length:6},()=>[])
  function tree(a,b,c,level){
    if(!level)return
    const m=(a+b)/2
    levels[level-1].push(a,b,c,m)
    tree(c,a,m,level-1)
    tree(b,c,m,level-1)
  }
  tree(8*stride,8,0,6)
  tree(8,8*stride,8*stride+8,6)
  return levels
}
export function ridges(tile,tolerance,visit){
  const {bounds:b,field:h}=tile,{width:w,height:d}=b
  const marked=new Uint8Array(w*d)
  const offsets=[]
  for(let z=0;z<d-1;z+=8)for(let x=0;x<w-1;x+=8)offsets.push(x+z*w)
  let depth=0
  for(const layer of hierarchy(w)){
    for(const start of offsets)for(let j=0;j<layer.length;j+=4){
      const i=layer[j+3]+start
      if(marked[i])continue
      const a=start+layer[j],e=start+layer[j+1],c=start+layer[j+2]
      if(depth&&(marked[(a+c)>>1]||marked[(e+c)>>1])){
        marked[i]=1
        continue
      }
      // The near coast and the highest, wind-worn cliffs deserve priority.
      // Negligible cuts under the sea cannot affect the silhouette.
      const high=Math.max(h[i],h[a],h[e])
      if(high< -26)continue
      const error=Math.abs(2*h[i]-h[a]-h[e])
      const limit=high>16400?.206:high>11000?.54:1.24
      if(error>tolerance*128*limit)marked[i]=1
    }
    depth++
  }
  const index=[],remap=new Uint32Array(w*d)
  let count=0
  function vertex(i){
    if(!remap[i]){
      visit(b.x+b.sx*(i%w)/(w-1),h[i]/64,b.z+b.sz*Math.floor(i/w)/(d-1))
      remap[i]=++count
    }
    return remap[i]-1
  }
  function walk(a,e,c,n){
    const m=(a+e)>>1
    if(n&&marked[m]){
      walk(c,a,m,n-1)
      walk(e,c,m,n-1)
    }else{
      index.push(vertex(a),vertex(e),vertex(c))
    }
  }
  for(const offset of offsets){
    walk(offset+8*w,offset+8,offset,6)
    walk(offset+8,offset+8*w,offset+8*w+8,6)
  }
  return {index,nx:w-1,nz:d-1}
}

export function islandGrid(tile,k,quality,visit){
  if(k===islands.length){
    // A separate, denser sheet spans the ground between A0 and R2.
    const b=tile.bounds
    const nx=[74,96,148,176][quality],nz=[114,148,181,221][quality]
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const x=b.x+b.sx*i/nx,z=b.z+b.sz*j/nz
      visit(x,tile.elevation(x,z),z)
    }
    return {nx,nz}
  }
  const [x,z,rx,rz]=islands[k]
  const near=k===0||k===1||k===7||k===8||k===3||k===6
  if(!near)return ridges(tile,[22,14,7.25,3.2][quality],visit)
  const size=[56,82,126,179][quality]*(rx<125?.54:1)
  const stride=Math.sqrt(rx/rz)
  const w=Math.ceil(size*stride),d=Math.ceil(size/stride)
  for(let j=0;j<=d;j++){
    const Z=z+(j/d-.5)*rz*2.62
    for(let i=0;i<=w;i++){
      const X=x+(i/w-.5)*rx*2.62
      visit(X,tile.elevation(X,Z),Z)
    }
  }
  return {nx:w,nz:d}
}
