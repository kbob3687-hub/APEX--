import * as T from 'three'

// Conservative occlusion for a street canyon. Project solid vertical facade
// panels into screen tiles. A cell is occluded only when *all four corners*
// are inside the same convex panel. Store the farthest possible depth of
// that panel. The car can see through every gap, no matter how small.
const width=112,height=64
const {min,max,floor,ceil}=Math
function panels(o){
  const g=o.geometry,idx=g.index?.array
  const attr=g.attributes.position
  if(!idx||o.material.side!==T.DoubleSide||o.material.transparent||o.material.alphaTest)return []
  const walls=[]
  const seen=new Set(),size=new T.Vector3()
  for(let i=0;i+5<idx.length;i+=6){
    seen.clear()
    for(let j=0;j<6;j++)seen.add(idx[i+j])
    if(seen.size!==4)continue
    const a=Array.from(seen,j=>new T.Vector3().fromBufferAttribute(attr,j).applyMatrix4(o.matrixWorld))
    const box=new T.Box3().setFromPoints(a)
    box.getSize(size)
    if(size.y<4.51||size.x+size.z<4.02)continue
    // Prove these are two triangles of one full rectangular upright, sharing
    // an actual diagonal. In particular never bridge a shop entrance.
    const [u,v,w,p]=a.sort((k,l)=>k.y-l.y||k.x-l.x||k.z-l.z)
    if(u.y!==v.y||w.y!==p.y||u.x!==w.x||u.z!==w.z||v.x!==p.x||v.z!==p.z)continue
    const diag=Array.from(seen).filter(j=>(j===idx[i]||j===idx[i+1]||j===idx[i+2])&&
      (j===idx[i+3]||j===idx[i+4]||j===idx[i+5]))
    if(diag.length!==2||attr.getY(diag[0])===attr.getY(diag[1])||
        attr.getX(diag[0])===attr.getX(diag[1])&&attr.getZ(diag[0])===attr.getZ(diag[1]))continue
    walls.push([u,v,p,w])
  }
  return walls
}
const px=new Float64Array(4),py=new Float64Array(4)
const a=new Float64Array(4),b=new Float64Array(4),c=new Float64Array(4)
function raster(quad,m,z){
  let lo=width,hi=0,bottom=height,top=0,far=0
  for(let j=0;j<4;j++){
    const {x,y,z:w}=quad[j]
    const d=m[3]*x+m[7]*y+m[11]*w+m[15]
    if(d<.64)return
    far=max(far,d)
    px[j]=(1+(m[0]*x+m[4]*y+m[8]*w+m[12])/d)*width*.5
    py[j]=(1+(m[1]*x+m[5]*y+m[9]*w+m[13])/d)*height*.5
    lo=min(lo,px[j]);hi=max(hi,px[j]);bottom=min(bottom,py[j]);top=max(top,py[j])
  }
  if(hi<=0||lo>=width||bottom>=height||top<=0)return
  const det=(px[1]-px[0])*(py[2]-py[0])-(py[1]-py[0])*(px[2]-px[0])
  if(Math.abs(det)<.01)return
  const sign=det>0?1:-1
  for(let j=0;j<4;j++){
    const k=(j+1)&3
    a[j]=sign*(py[j]-py[k])
    b[j]=sign*(px[k]-px[j])
    c[j]=-a[j]*px[j]-b[j]*py[j]+min(0,a[j])+min(0,b[j])-.001
  }
  for(let x=max(0,ceil(lo));x<min(width,floor(hi));x++){
    let low=0,high=height-1
    for(let j=0;j<4;j++){
      const v=-c[j]-a[j]*x
      if(b[j]>0)low=max(low,v/b[j])
      else if(b[j]<0)high=min(high,v/b[j])
      else if(v>0){high=-1;break}
    }
    for(let i=x*height+ceil(low);i<=x*height+floor(high);i++)z[i]=min(z[i],far+.06)
  }
}
function hidden(box,m,depth){
  let nearest=Infinity,l=width,r=0,b=height,t=0
  for(let j=0;j<8;j++){
    const x=(j&1?box.max:box.min).x,y=(j&2?box.max:box.min).y,z=(j&4?box.max:box.min).z
    const d=m[3]*x+m[7]*y+m[11]*z+m[15]
    if(d<2)return false
    const u=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)*width*.5
    const v=(1+(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*height*.5
    l=min(l,u);r=max(r,u);b=min(b,v);t=max(t,v)
    nearest=min(d,nearest)
  }
  const first=max(0,floor(b-.14)),last=min(height-1,floor(t+.14))
  for(let j=max(0,floor(l-.14));j<=min(width-1,floor(r+.14));j++)
    for(let i=j*height+first;i<=j*height+last;i++)if(depth[i]>=nearest)return false
  return true
}
function active(o){
  for(let item=o;item;item=item.parent)if(!item.visible)return false
  return true
}
function extent(g){
  const p=g.attributes.position
  if(g.boundingBox)return g.boundingBox.clone()
  if(!g.index||!Number.isFinite(g.drawRange.count)){
    g.computeBoundingBox()
    return g.boundingBox.clone()
  }
  const box=new T.Box3(),v=new T.Vector3()
  for(let i=g.drawRange.start;i<g.drawRange.start+g.drawRange.count;i++)
    box.expandByPoint(v.fromBufferAttribute(p,g.index.getX(i)))
  return box
}

export function streetView(scene,garage){
  const occluders=[],objects=[],off=[],facades=[]
  const clip=new T.Matrix4(),volume=new T.Frustum()
  const depth=new Float32Array(width*height)
  const point=new T.Vector3()
  const stats={windows:0,frustum:0,door:0,blocked:0,triangles:0}
  scene.traverse(o=>{
    if(o.userData.facadeCells)facades.push(o.userData.facadeCells)
    if(!o.isMesh||o.matrixWorldAutoUpdate||o.isInstancedMesh||!o.frustumCulled||o.isSkinnedMesh)return
    if(o.material.name?.startsWith('Quay / ')){
      const faces=panels(o)
      if(faces.length){
        stats.windows+=faces.length
        occluders.push({o,faces})
      }
      return
    }
    // The vertex shader of the billboard foliage can leave its input box.
    // Only test rigid meshes and leave the receiver and sky domes alone.
    const g=o.geometry,idx=g.index
    if(!idx||idx.count<126||o.name==='Block depth'||o.material.isShaderMaterial||o.layers.isEnabled(6))return
    const box=extent(g).applyMatrix4(o.matrixWorld).expandByScalar(.27)
    if(!g.boundingSphere)g.computeBoundingSphere()
    const sphere=g.boundingSphere.clone().applyMatrix4(o.matrixWorld)
    if(!isFinite(sphere.radius))return
    objects.push({o,box,sphere})
  })
  function reject(box){
    if(!volume.intersectsBox(box))stats.frustum++
    else if(garage.portal&&garage.portal.some(plane=>{
      const {normal:n}=plane
      point.x=n.x>0?box.max.x:box.min.x
      point.y=n.y>0?box.max.y:box.min.y
      point.z=n.z>0?box.max.z:box.min.z
      return plane.distanceToPoint(point)<-.05
    }))stats.door++
    else if(hidden(box,clip.elements,depth))stats.blocked++
    else return false
    return true
  }
  return {stats,clip(cam){
    stats.blocked=stats.door=stats.frustum=stats.triangles=0
    if(cam.position.z> -933||cam.position.x>1485||garage.closed)return
    cam.updateMatrixWorld(true)
    clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    volume.setFromProjectionMatrix(clip)
    depth.fill(Infinity)
    for(const {o,faces} of occluders){
      if(!active(o)||!o.layers.test(cam.layers))continue
      for(const face of faces)raster(face,clip.elements,depth)
    }
    for(const cells of facades)stats.triangles+=cells.clip(reject)
    for(const {o,box,sphere} of objects){
      // An occluded prop could still cast a nearby shadow. Leave all active
      // casters alone. This does not affect probes, rain or mirror frames.
      if(o.castShadow||!active(o)||!volume.intersectsSphere(sphere))continue
      if(!reject(box))continue
      o.visible=false
      off.push(o)
      stats.triangles+=Math.min(o.geometry.drawRange.count,o.geometry.index.count)/3
    }
  },restore(){
    for(const cells of facades)cells.restore()
    for(const o of off)o.visible=true
    off.length=0
  }}
}
